import { useEffect, useState } from 'react';
import { usePlayer } from '../../hooks/usePlayer';
import { isAdminUid } from '../../config/admin';
import {
  getFutbolTeamDetail,
  fireFutbolManager,
  resignFutbolManager,
  respondFutbolManagerHandover,
  respondFutbolManagerApplication,
  listFutbolManagerApplications,
  unbanFutbolManager,
  listFutbolTeamForManagers,
  cancelFutbolManagerListing,
  emptyFutbolTreasuryAndReclaim,
  withdrawFutbolTreasury20Percent,
  openFutbolTreasuryWithdrawRequest,
  respondFutbolTreasuryWithdrawRequest,
  donateFutbolTreasury,
  runFutbolBotTreasuryFixNow,
  runFutbolBotPlayerBoostNow,
} from '../../services/gameActions';
import QuantityStepper from '../QuantityStepper/QuantityStepper';
import ConfirmModal from '../ConfirmModal/ConfirmModal';
import FutbolLevelBar from './FutbolLevelBar';
import ManagerBooklet from '../ManagerBooklet/ManagerBooklet';
import './FutbolTakimim.css';
import './FutbolMenajer.css';

const DONATE_QUICK_AMOUNTS = [1000, 10000, 100000];
const INACTIVE_LIMIT = 3; // functions/index.js FUTBOL_MANAGER_INACTIVE_DAYS
const fmt = (n) => Number(n || 0).toLocaleString('tr-TR');

// FutbolMenajer — Bölüm 10/16 role-aware panel: takımın başkanı VEYA
// menajeri buradan takımın kasa/destek durumunu, maaş/borç bilgisini ve
// devir araçlarını (kasadan çekim, bağış, işten atma/istifa, ilan/başvuru
// yönetimi, oto-bot geri alma) yönetir.
// v237: panel baştan tasarlandı (kartlar, kasa özeti, tek "Kasadan Para Çek" akışı,
// bağışta cüzdan bakiyesi, menajer aktiflik göstergesi). İşlevler / sunucu çağrıları aynı.
export default function FutbolMenajer({ team, role }) {
  const { player } = usePlayer();
  const [detail, setDetail] = useState(null);
  const [applications, setApplications] = useState(null);
  const [bannedManagers, setBannedManagers] = useState([]); // v142 — cezalı menajerler (sadece başkan)
  const [unbanTarget, setUnbanTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [confirmAction, setConfirmAction] = useState(null); // 'fire' | 'resign'
  const [open, setOpen] = useState(null); // v237: açık kasa işlemi — 'withdraw' | 'donate' | null
  const [donateAmount, setDonateAmount] = useState(0);
  const [withdrawAmount, setWithdrawAmount] = useState(0);
  const [withdrawNote, setWithdrawNote] = useState('');
  const [showBooklet, setShowBooklet] = useState(false);

  const isManaged = Boolean(team.managerUid);
  const isAutoManaged = !isManaged && Boolean(team.autoManaged);
  const isOwnerActiveNoManager = role === 'owner' && !isManaged && !isAutoManaged;
  const hasPendingHandover = Boolean(team.pendingHandoverUid);
  const handoverAwaitingApproval = hasPendingHandover && !team.pendingHandoverApproved;
  const isAdmin = isAdminUid(player?.id);
  const myGold = Math.max(0, Math.floor(Number(player?.gold) || 0));

  const loadDetail = () => {
    getFutbolTeamDetail(team.id)
      .then((res) => setDetail(res?.data?.team || null))
      .catch(() => {});
  };

  useEffect(() => {
    loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team.id, team.managerUid, team.ownerUid]);

  const loadApplications = () => {
    if (role !== 'owner' || !team.managerListingOpen) {
      setApplications(null);
      setBannedManagers([]);
      return;
    }
    listFutbolManagerApplications(team.id)
      .then((res) => {
        setApplications(res?.data?.applications || []);
        setBannedManagers(Array.isArray(res?.data?.bannedManagers) ? res.data.bannedManagers : []);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadApplications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team.id, team.managerListingOpen]);

  // true: işlem başarılı (formlar sıfırlanır)
  const runAction = async (fn, successMsg) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await fn();
      if (successMsg) setMessage(typeof successMsg === 'function' ? successMsg(res) : successMsg);
      return true;
    } catch (err) {
      setError(err?.message || 'İşlem başarısız.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async () => {
    const action = confirmAction;
    setConfirmAction(null);
    if (action === 'fire') {
      await runAction(() => fireFutbolManager(team.id), 'Menajer anında işten çıkarıldı.');
    } else if (action === 'resign') {
      await runAction(() => resignFutbolManager(team.id), 'İstifa ettin.');
    }
  };

  const treasury = Number(team.treasury) || 0;
  const withdrawBase = Math.floor((team.treasuryWithdrawBase || 0) * 0.2);
  const withdrawnToday = Number(team.treasuryWithdrawnToday) || 0;
  const withdrawAllowance = Math.max(0, Math.min(treasury, withdrawBase - withdrawnToday));
  const pendingReq = team.pendingTreasuryWithdrawRequest || null;
  // v237: tek "Kasadan Para Çek" — %20 hakkı içindeyse doğrudan çekilir, üstündeyse menajere talep gider
  const overLimit = withdrawAmount > withdrawAllowance;
  const withdrawMax = pendingReq ? withdrawAllowance : treasury;
  const leftPct = withdrawBase > 0 ? Math.max(0, Math.min(100, Math.round((withdrawAllowance / withdrawBase) * 100))) : 0; // kalan hak

  // v237: menajer aktiflik (3 gün kuralı) — son 19:00 kontrolünden beri işlem yaptı mı
  const lastActMs = Number(team.managerLastActiveAtMs) || 0;
  const checkedMs = Number(team.managerActivityCheckedAtMs) || 0;
  const activeSinceCheck = lastActMs > 0 && lastActMs > checkedMs;
  const inactiveStreak = Math.max(0, Number(team.managerInactiveStreak) || 0);

  const toggle = (k) => {
    setOpen((v) => (v === k ? null : k));
    setError('');
    setMessage('');
  };

  const donateBox = (
    <div className="fm-sheet">
      <div className="fm-wallet">
        <span>👛 Cüzdanındaki altın</span>
        <b>{fmt(myGold)}</b>
      </div>
      <QuantityStepper value={donateAmount} onChange={setDonateAmount} quickAmounts={DONATE_QUICK_AMOUNTS} max={myGold} />
      <button
        className="fm-btn fm-btn-green fm-wide"
        disabled={busy || donateAmount <= 0 || donateAmount > myGold}
        onClick={async () => {
          if (await runAction(() => donateFutbolTreasury(team.id, donateAmount), `${fmt(donateAmount)} altın kasaya bağışlandı.`)) setDonateAmount(0);
        }}
      >
        🎁 {donateAmount > 0 ? `${fmt(donateAmount)} altın bağışla` : 'Bağış miktarını seç'}
      </button>
      {donateAmount > myGold && <p className="fm-hint fm-hint-warn">Cüzdanında bu kadar altın yok.</p>}
    </div>
  );

  return (
    <div className="fm-wrap">
      {/* --- Üst kart: takım + roller --- */}
      <div className="fm-hero">
        <div className="fm-hero-top">
          <div className="fm-hero-title">
            <span className="fm-hero-icon">💼</span>
            <div>
              <p className="fm-hero-name">{team.name || 'Takımım'}</p>
              <p className="fm-hero-sub">{role === 'owner' ? 'Başkan paneli' : 'Menajer paneli'}</p>
            </div>
          </div>
          <button className="fm-chip-btn" onClick={() => setShowBooklet(true)}>
            📖 Kitapçık
          </button>
        </div>
        <div className="fm-people">
          <div className="fm-person">
            <span className="fm-person-role">👑 Başkan</span>
            <span className="fm-person-name">{detail?.chairman || '…'}</span>
          </div>
          <div className="fm-person">
            <span className="fm-person-role">🧑‍💼 Menajer</span>
            <span className="fm-person-name">
              {isManaged ? (
                <>
                  {detail?.managerName || '…'} <em className="fm-lvl">Sv. {detail?.managerLevel ?? 0}</em>
                </>
              ) : isAutoManaged ? (
                '🤖 Oto-bot'
              ) : (
                <span className="fm-muted">Yok</span>
              )}
            </span>
          </div>
        </div>
        {(role === 'manager' || !isManaged) && (
          <div className="fm-level">
            <FutbolLevelBar player={player} />
          </div>
        )}
      </div>

      {error && <p className="fm-msg fm-msg-err">{error}</p>}
      {message && <p className="fm-msg fm-msg-ok">{message}</p>}

      {/* --- Bekleyen devralma onayı (SADECE başkan, henüz onaylanmamışsa) --- */}
      {role === 'owner' && handoverAwaitingApproval && (
        <div className="fm-card fm-card-alert">
          <p className="fm-card-title">🔁 Devralma Talebi</p>
          <p className="fm-hint">Seviye {team.pendingHandoverLevel ?? 0} bir menajer takımını devralmak istiyor.</p>
          <div className="fm-row">
            <button className="fm-btn fm-btn-cyan" disabled={busy} onClick={() => runAction(() => respondFutbolManagerHandover(team.id, true), 'Devralma onaylandı.')}>
              Onayla
            </button>
            <button className="fm-btn fm-btn-ghost" disabled={busy} onClick={() => runAction(() => respondFutbolManagerHandover(team.id, false), 'Devralma reddedildi.')}>
              Reddet
            </button>
          </div>
        </div>
      )}

      {/* --- Onaylanmış ama henüz yürütülmemiş devralma bilgisi --- */}
      {hasPendingHandover && team.pendingHandoverApproved && (
        <div className="fm-card fm-card-info">
          <p className="fm-hint">
            {role === 'manager'
              ? `Seviye ${team.pendingHandoverLevel ?? 0} bir menajer yarın 19:00'da seni devralacak.`
              : "Yeni menajer yarın 19:00'da göreve başlayacak."}
          </p>
        </div>
      )}

      {/* --- Kasa özeti --- */}
      {(isManaged || isAutoManaged) && (
        <div className="fm-stats">
          <div className="fm-stat fm-stat-green">
            <span className="fm-stat-label">💰 Takım Kasası</span>
            <b className="fm-stat-val">{fmt(treasury)}</b>
          </div>
          <div className="fm-stat fm-stat-cyan">
            <span className="fm-stat-label">🎯 Transfer Desteği</span>
            <b className="fm-stat-val">{fmt(team.transferSupport)}</b>
          </div>
          {isManaged && detail?.managerSalary != null && (
            <div className="fm-stat fm-stat-yellow">
              <span className="fm-stat-label">💵 Menajer Maaşı</span>
              <b className="fm-stat-val">
                {fmt(detail.managerSalary)}
                <small>/gün</small>
              </b>
            </div>
          )}
          {team.salaryDebt > 0 && (
            <div className="fm-stat fm-stat-red">
              <span className="fm-stat-label">⚠️ Maaş Borcu</span>
              <b className="fm-stat-val">{fmt(team.salaryDebt)}</b>
            </div>
          )}
        </div>
      )}

      {/* --- v237: menajer aktiflik (3 gün kuralı) --- */}
      {isManaged && (
        <div className={`fm-activity${activeSinceCheck ? ' ok' : inactiveStreak >= INACTIVE_LIMIT - 1 ? ' warn' : ''}`}>
          <span className="fm-activity-dot" />
          <div className="fm-activity-text">
            <b>{activeSinceCheck ? 'Bugün aktif' : 'Bugün henüz işlem yok'}</b>
            <span>
              {role === 'manager'
                ? `Hareketsiz gün: ${inactiveStreak}/${INACTIVE_LIMIT} — 19:00'a kadar kadro, transfer, antrenman ya da doktor işlemi yaparsan sayılır.`
                : `Menajerin hareketsiz gün sayısı: ${inactiveStreak}/${INACTIVE_LIMIT}.`}
            </span>
          </div>
        </div>
      )}

      {/* --- OTO-BOT (başkan 5+ gün pasif) --- */}
      {isAutoManaged && role === 'owner' && (
        <div className="fm-card fm-card-info">
          <p className="fm-card-title">🤖 Oto-bot modu</p>
          <p className="fm-hint">5+ gündür pasif olduğun için takım geçici olarak oto-bot modunda.</p>
          <button className="fm-btn fm-btn-cyan fm-wide" disabled={busy} onClick={() => runAction(() => emptyFutbolTreasuryAndReclaim(team.id), 'Takımı geri aldın.')}>
            Kasayı Boşalt ve Takımı Geri Al
          </button>
        </div>
      )}

      {/* --- MANAGED: başkan araçları --- */}
      {isManaged && role === 'owner' && (
        <div className="fm-card">
          <p className="fm-card-title">🏦 Kasa İşlemleri</p>
          <div className="fm-actions">
            <button className={`fm-action${open === 'withdraw' ? ' on' : ''}`} onClick={() => toggle('withdraw')}>
              <span className="fm-action-ico">💸</span>
              <span className="fm-action-txt">
                <b>Kasadan Para Çek</b>
                <small>Bugünkü hakkın: {fmt(withdrawAllowance)}</small>
              </span>
            </button>
            <button className={`fm-action fm-action-green${open === 'donate' ? ' on' : ''}`} onClick={() => toggle('donate')}>
              <span className="fm-action-ico">🎁</span>
              <span className="fm-action-txt">
                <b>Kasaya Bağış Yap</b>
                <small>Cüzdanın: {fmt(myGold)}</small>
              </span>
            </button>
          </div>

          {open === 'withdraw' && (
            <div className="fm-sheet">
              <div className="fm-quota">
                <div className="fm-quota-head">
                  <span>Günlük %20 hakkı</span>
                  <b>
                    {fmt(withdrawAllowance)} <small>/ {fmt(withdrawBase)}</small>
                  </b>
                </div>
                <div className="fm-bar">
                  <i style={{ width: `${leftPct}%` }} />
                </div>
                <p className="fm-hint">Hakkın her gün 19:00'da kasadaki bakiyeye göre yenilenir. Üstünde bir tutar için menajerinin onayı gerekir.</p>
              </div>
              {pendingReq && (
                <p className="fm-pending">
                  ⏳ {fmt(pendingReq.amount)} altınlık talebin menajer onayı bekliyor — şimdilik en çok günlük hakkın kadar çekebilirsin.
                </p>
              )}
              <QuantityStepper value={withdrawAmount} onChange={setWithdrawAmount} quickAmounts={DONATE_QUICK_AMOUNTS} max={withdrawMax} />
              {withdrawAllowance > 0 && withdrawAmount !== withdrawAllowance && (
                <button className="fm-chip-btn fm-chip-fill" onClick={() => setWithdrawAmount(withdrawAllowance)}>
                  Hakkımın tamamı: {fmt(withdrawAllowance)}
                </button>
              )}
              {overLimit && (
                <>
                  <p className="fm-hint fm-hint-warn">Bu tutar günlük %20 hakkını aşıyor — çekim menajerinin onayıyla yapılır.</p>
                  <textarea
                    className="fm-note"
                    rows={2}
                    maxLength={200}
                    placeholder="Menajerine not (isteğe bağlı)"
                    value={withdrawNote}
                    onChange={(e) => setWithdrawNote(e.target.value)}
                  />
                </>
              )}
              <button
                className={`fm-btn fm-wide ${overLimit ? 'fm-btn-yellow' : 'fm-btn-cyan'}`}
                disabled={busy || withdrawAmount <= 0 || withdrawAmount > treasury || (overLimit && Boolean(pendingReq))}
                onClick={async () => {
                  const amt = withdrawAmount;
                  const ok = overLimit
                    ? await runAction(() => openFutbolTreasuryWithdrawRequest(team.id, amt, withdrawNote), `${fmt(amt)} altınlık talebin menajerine iletildi.`)
                    : await runAction(() => withdrawFutbolTreasury20Percent(team.id, amt), `${fmt(amt)} altın kasadan hesabına çekildi.`);
                  if (ok) {
                    setWithdrawAmount(0);
                    setWithdrawNote('');
                  }
                }}
              >
                {withdrawAmount <= 0 ? 'Çekilecek tutarı seç' : overLimit ? `📨 Menajere Talep Gönder (${fmt(withdrawAmount)})` : `💸 Kasadan Çek (${fmt(withdrawAmount)})`}
              </button>
            </div>
          )}

          {open === 'donate' && donateBox}

          {pendingReq && open !== 'withdraw' && (
            <p className="fm-pending">⏳ {fmt(pendingReq.amount)} altınlık fazla çekim talebin menajerinin onayını bekliyor.</p>
          )}
        </div>
      )}

      {/* --- MANAGED: menajer araçları --- */}
      {isManaged && role === 'manager' && (
        <>
          {pendingReq && (
            <div className="fm-card fm-card-alert">
              <p className="fm-card-title">📨 Başkanın Çekim Talebi</p>
              <p className="fm-hint">
                Başkan kasadan <b className="fm-gold">{fmt(pendingReq.amount)} altın</b> çekmek istiyor (günlük %20 hakkının üstünde).
              </p>
              {pendingReq.note ? <p className="fm-quote">“{pendingReq.note}”</p> : null}
              <div className="fm-row">
                <button className="fm-btn fm-btn-cyan" disabled={busy} onClick={() => runAction(() => respondFutbolTreasuryWithdrawRequest(team.id, true), 'Talebi onayladın.')}>
                  Onayla
                </button>
                <button className="fm-btn fm-btn-ghost" disabled={busy} onClick={() => runAction(() => respondFutbolTreasuryWithdrawRequest(team.id, false), 'Talebi reddettin.')}>
                  Reddet
                </button>
              </div>
            </div>
          )}
          <div className="fm-card">
            <p className="fm-card-title">🏦 Kasa</p>
            <div className="fm-actions">
              <button className={`fm-action fm-action-green${open === 'donate' ? ' on' : ''}`} onClick={() => toggle('donate')}>
                <span className="fm-action-ico">🎁</span>
                <span className="fm-action-txt">
                  <b>Kasaya Bağış Yap</b>
                  <small>Cüzdanın: {fmt(myGold)}</small>
                </span>
              </button>
            </div>
            {open === 'donate' && donateBox}
            <p className="fm-hint">Menajer kasadan kendine para çekemez; kasaya kendi altınından bağış yapabilir.</p>
          </div>
        </>
      )}

      {/* --- OWNER_ACTIVE: menajerlik ilanı --- */}
      {isOwnerActiveNoManager && (
        <div className="fm-card">
          <p className="fm-card-title">📢 Menajerlik İlanı</p>
          {team.managerListingOpen ? (
            <>
              <div className="fm-row fm-row-between">
                <span className="fm-badge-live">🟢 Takımın menajerliğe açık</span>
                <button className="fm-btn fm-btn-ghost fm-btn-sm" disabled={busy} onClick={() => runAction(() => cancelFutbolManagerListing(team.id), 'İlanı iptal ettin.').then(loadApplications)}>
                  İlanı İptal Et
                </button>
              </div>
              <p className="fm-sub">Başvurular {applications?.length ? <em className="fm-count">{applications.length}</em> : null}</p>
              {applications === null && <p className="fm-hint">Yükleniyor…</p>}
              {applications?.length === 0 && <p className="fm-hint">Henüz başvuru yok.</p>}
              {applications?.map((a) => (
                <div key={a.id} className="fm-item">
                  <div className="fm-item-info">
                    <b>{a.applicantName}</b>
                    <small>Seviye {a.applicantLevel}</small>
                  </div>
                  <div className="fm-row">
                    <button
                      className="fm-btn fm-btn-cyan fm-btn-sm"
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          () => respondFutbolManagerApplication(team.id, a.applicantUid, true),
                          (res) => (res?.data?.startedNow ? 'Başvuru kabul edildi — menajer göreve hemen başladı.' : "Başvuru kabul edildi — menajer yarın 19:00'da göreve başlayacak.")
                        ).then(loadApplications)
                      }
                    >
                      Kabul Et
                    </button>
                    <button
                      className="fm-btn fm-btn-ghost fm-btn-sm"
                      disabled={busy}
                      onClick={() => runAction(() => respondFutbolManagerApplication(team.id, a.applicantUid, false), 'Başvuru reddedildi.').then(loadApplications)}
                    >
                      Reddet
                    </button>
                  </div>
                </div>
              ))}
              {/* v142 — Cezalı menajerler: sadece başkan, sadece cezalı varsa */}
              {role === 'owner' && bannedManagers.length > 0 && (
                <>
                  <p className="fm-sub">Cezalı Menajerler</p>
                  {bannedManagers.map((b) => (
                    <div key={b.uid} className="fm-item">
                      <div className="fm-item-info">
                        <b>{b.name}</b>
                        <small>Seviye {b.level ?? 0} · Bu sezon başvuramaz</small>
                      </div>
                      <button className="fm-btn fm-btn-ghost fm-btn-sm fm-btn-x" disabled={busy} aria-label="Cezayı kaldır" title="Cezayı kaldır" onClick={() => setUnbanTarget(b)}>
                        ✕
                      </button>
                    </div>
                  ))}
                </>
              )}
            </>
          ) : (
            <>
              <p className="fm-hint">Takımını menajerliğe açarsan oyuncular başvurabilir; kabul ettiğin menajer kadroyu senin yerine yönetir.</p>
              <button className="fm-btn fm-btn-cyan fm-wide" disabled={busy} onClick={() => runAction(() => listFutbolTeamForManagers(team.id), 'Takım menajerliğe açıldı.').then(loadApplications)}>
                Menajerliğe Aç
              </button>
            </>
          )}
        </div>
      )}

      {/* --- Tehlikeli işlemler --- */}
      {isManaged && (role === 'owner' || role === 'manager') && (
        <div className="fm-danger">
          {role === 'owner' ? (
            <button className="fm-btn fm-btn-red fm-wide" disabled={busy} onClick={() => setConfirmAction('fire')}>
              🚪 Menajeri İşten At
            </button>
          ) : (
            <button className="fm-btn fm-btn-red fm-wide" disabled={busy} onClick={() => setConfirmAction('resign')}>
              🚪 İstifa Et
            </button>
          )}
        </div>
      )}

      {isAdmin && (
        <div className="fm-card fm-card-admin">
          <p className="fm-card-title">🔧 Admin</p>
          <button
            className="fm-btn fm-btn-ghost fm-wide"
            disabled={busy}
            onClick={() => runAction(() => runFutbolBotTreasuryFixNow(), "Bot kökenli takımların kasası 100.000'e sabitlendi (zaten çalıştıysa hiçbir şey değişmedi).")}
            title="Deploy sonrası 19:00'ı beklemeden bot kökenli takımların kasasını hemen 100.000'e sabitler (tek seferlik başlangıç düzeltmesi). İkinci çağrıda hiçbir şey yapmaz. (Sadece sen görebilirsin.)"
          >
            Bot Takım Kasalarını Şimdi Düzelt
          </button>
          <button
            className="fm-btn fm-btn-ghost fm-wide"
            disabled={busy}
            onClick={() => runAction(() => runFutbolBotPlayerBoostNow(), "Bot kökenli takımlara her mevkiden 1'er oyuncu (yaş 20-25, güç 50-100) eklendi (zaten çalıştıysa hiçbir şey değişmedi).")}
            title="Bot kökenli takımlara hemen her mevkiden 1'er yeni oyuncu ekler — tek seferlik takviye. İkinci çağrıda hiçbir şey yapmaz. (Sadece sen görebilirsin.)"
          >
            Bot Takımlara Oyuncu Takviyesi Yap
          </button>
        </div>
      )}

      {confirmAction === 'fire' && (
        <ConfirmModal
          title="Menajeri İşten At"
          message="Menajer ANINDA işten çıkarılacak ve SMS ile haberdar olacak. Kasada yeterli para varsa o günkü maaşı (ve varsa borcu) hemen ödenir, yetmezse yettiği kadarı ödenir. Devam etmek istediğine emin misin?"
          confirmLabel="Evet, İşten At"
          onConfirm={handleConfirm}
          onCancel={() => setConfirmAction(null)}
        />
      )}
      {confirmAction === 'resign' && (
        <ConfirmModal
          title="İstifa Et"
          message="Bu takımdan istifa etmek istediğine emin misin? Bu sezon bu takıma tekrar başvuramazsın."
          confirmLabel="Evet, İstifa Et"
          onConfirm={handleConfirm}
          onCancel={() => setConfirmAction(null)}
        />
      )}
      {unbanTarget && (
        <ConfirmModal
          title="Cezayı Kaldır"
          message={`${unbanTarget.name} adlı menajerin cezası kaldırılacak. Bu menajer sezon bitmeden takımına tekrar başvuru yapabilir. Emin misin?`}
          confirmLabel="Evet, Cezayı Kaldır"
          onConfirm={() => {
            const target = unbanTarget;
            setUnbanTarget(null);
            runAction(() => unbanFutbolManager(team.id, target.uid), `${target.name} adlı menajerin cezası kaldırıldı — tekrar başvuru yapabilir.`).then(loadApplications);
          }}
          onCancel={() => setUnbanTarget(null)}
        />
      )}
      {showBooklet && <ManagerBooklet onClose={() => setShowBooklet(false)} />}
    </div>
  );
}
