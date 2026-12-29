import { logout, db, doc, updateDoc, setDoc, auth, updateProfile, onSnapshot } from '../services/firebase.ts';
import React, { useRef, useState, useEffect } from 'react';
import { Player, Page, PixConfig } from '../types.ts';
import { MASTER_ADMIN_EMAIL, MAIN_LOGO_URL } from '../constants.tsx';
import { requestNotificationPermission, getNotificationStatus, sendPushNotification, testBackgroundPush } from '../services/notificationService.ts';
import { getBackgroundDiagnostics, BackgroundDiagnostics } from '../services/backgroundKeepAlive.ts';
import { PWAInstallButton } from '../components/PWAInstallButton.tsx';
import { PixPaymentModal, PixIcon } from '../components/PixPaymentModal.tsx';
import { DEFAULT_PIX_CONFIG } from '../utils/pixUtils.ts';
import { SeasonArchiveModal } from '../components/SeasonArchiveModal.tsx';

const Profile: React.FC<{ 
  player: Player; 
  currentUser?: any;
  currentUserEmail?: string; 
  players?: Player[];
  isMaintenance?: boolean;
  christmasThemeMode?: 'auto' | 'enabled' | 'disabled';
  isChristmasThemeActive?: boolean;
  activeSeason?: number;
  archivedSeasons?: number[];
  onPageChange: (page: Page) => void;
  onLogout?: () => void;
  onPreviewMaintenance?: () => void;
}> = ({ 
  player, 
  currentUser, 
  currentUserEmail, 
  players = [],
  isMaintenance = false, 
  christmasThemeMode = 'auto',
  isChristmasThemeActive = false,
  activeSeason = 2026,
  archivedSeasons = [],
  onPageChange, 
  onLogout, 
  onPreviewMaintenance 
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isTogglingMaintenance, setIsTogglingMaintenance] = useState(false);
  const [isUpdatingChristmas, setIsUpdatingChristmas] = useState(false);
  const [isSeasonModalOpen, setIsSeasonModalOpen] = useState(false);
  const [editedName, setEditedName] = useState(player.name);
  const [editedPosition, setEditedPosition] = useState(player.position);
  const [editedPlayerType, setEditedPlayerType] = useState(player.playerType || 'avulso');
  const [notifStatus, setNotifStatus] = useState(getNotificationStatus());
  const [bgDiagnostics, setBgDiagnostics] = useState<BackgroundDiagnostics | null>(null);
  const [isTestingBgPush, setIsTestingBgPush] = useState(false);
  const [bgTestFeedback, setBgTestFeedback] = useState<string | null>(null);
  const [isPixFineOpen, setIsPixFineOpen] = useState(false);
  const [pixConfig, setPixConfig] = useState<PixConfig>(DEFAULT_PIX_CONFIG);
  const [prices, setPrices] = useState({ mensalista: 60, avulso: 40, multa: 20 });

  useEffect(() => {
    const unsub = onSnapshot(doc(db, "settings", "finance"), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as any;
        setPrices({
          mensalista: Number(data.mensalista) || 60,
          avulso: Number(data.avulso) || 40,
          multa: Number(data.multa) || 20
        });
        setPixConfig({
          pixKey: data.pixKey || DEFAULT_PIX_CONFIG.pixKey,
          pixKeyType: data.pixKeyType || DEFAULT_PIX_CONFIG.pixKeyType,
          receiverName: data.receiverName || DEFAULT_PIX_CONFIG.receiverName,
          receiverCity: data.receiverCity || DEFAULT_PIX_CONFIG.receiverCity,
          bankLabel: data.bankLabel || DEFAULT_PIX_CONFIG.bankLabel
        });
      }
    });
    return () => unsub();
  }, []);
  
  // Sincronizar campos quando o perfil for carregado do Firestore
  useEffect(() => {
    if (player) {
      setEditedName(player.name || '');
      setEditedPosition(player.position || 'Zagueiro');
      setEditedPlayerType(player.playerType || 'avulso');
    }
  }, [player?.id, player?.name, player?.position, player?.playerType]);

  useEffect(() => {
    getBackgroundDiagnostics().then(setBgDiagnostics).catch(() => {});
  }, [notifStatus]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const isMaster = currentUserEmail === MASTER_ADMIN_EMAIL || currentUser?.email === MASTER_ADMIN_EMAIL;
  const isAdm = player.role === 'admin' || isMaster;
  const hasFine = Boolean(player.hasNoShowFine || player.hasLateRemovalFine || (player.fineAmount && player.fineAmount > 0));
  const fineVal = player.fineAmount || prices.multa || 20;

  const isDirty = editedName !== player.name || editedPosition !== player.position || (isAdm && editedPlayerType !== player.playerType);

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto pb-6 gap-4 animate-fade-in">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        {/* Left Column: Player Card */}
        <div className="md:col-span-5 flex flex-col items-center">
          <div className="w-full bg-white rounded-2xl overflow-hidden border border-navy-deep/12 shadow-[0_6px_24px_rgba(0,58,117,0.05)] flex flex-col items-center text-center relative">
            {/* Filete xadrez Croácia sutil */}
            <div className="flex h-[3px] w-full overflow-hidden" aria-hidden="true">
              {Array.from({ length: 24 }).map((_, idx) => (
                <span
                  key={idx}
                  className={`flex-1 h-full ${
                    idx % 3 === 0 ? 'bg-primary-container' : idx % 3 === 1 ? 'bg-white' : 'bg-navy-deep'
                  }`}
                />
              ))}
            </div>

            <div className="w-full p-4 sm:p-5 flex flex-col items-center">
              {/* Top Bar inside Card: Role + Logout */}
              <div className="w-full flex items-center justify-between mb-2">
                <span className={`text-[10px] px-2 py-0.5 rounded-md uppercase tracking-wider font-bold ${
                  isAdm
                    ? 'bg-primary-container/10 text-primary-container border border-primary-container/20'
                    : 'bg-navy-deep/8 text-navy-deep'
                }`}>
                  {isAdm ? 'Diretoria' : 'Atleta'}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    try { await logout(); } catch {}
                    if (onLogout) onLogout();
                  }}
                  className="min-h-[34px] px-2.5 rounded-lg bg-surface-container-low hover:bg-primary-container/10 text-primary-container font-headline-sm text-xs font-bold flex items-center gap-1 border border-navy-deep/10 active:scale-95 transition-all"
                  title="Sair da Conta"
                >
                  <span className="material-symbols-outlined text-[16px]">logout</span>
                  <span>SAIR</span>
                </button>
              </div>

              <div className="relative my-2">
                <div
                  className={`w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border-2 ${
                    isAdm ? 'border-primary-container' : 'border-navy-deep/15'
                  } overflow-hidden relative z-10 bg-surface-container cursor-pointer`}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <img src={player.photoUrl} className="w-full h-full object-cover" alt="" referrerPolicy="no-referrer" />
                  {isUploading && (
                    <div className="absolute inset-0 bg-navy-deep/60 backdrop-blur-xs flex items-center justify-center">
                      <div className="w-7 h-7 border-[3px] border-white border-t-transparent rounded-full animate-spin"></div>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute -bottom-2 -right-2 w-9 h-9 bg-navy-deep hover:bg-[#002e5e] text-white rounded-xl flex items-center justify-center z-20 ring-2 ring-white active:scale-95 transition-all"
                  title="Alterar Foto"
                >
                  <span className="material-symbols-outlined text-[17px]">add_a_photo</span>
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0]; if (!file) return;
                    setIsUploading(true);
                    try {
                      // Comprimir imagem para max 320x320 JPEG leve (~25KB)
                      const photoBase64 = await new Promise<string>((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onload = (ev) => {
                          const img = new Image();
                          img.onload = () => {
                            const maxDim = 320;
                            let w = img.width;
                            let h = img.height;
                            if (w > h && w > maxDim) {
                              h = Math.round((h * maxDim) / w);
                              w = maxDim;
                            } else if (h > maxDim) {
                              w = Math.round((w * maxDim) / h);
                              h = maxDim;
                            }
                            const canvas = document.createElement('canvas');
                            canvas.width = w;
                            canvas.height = h;
                            const ctx = canvas.getContext('2d');
                            if (!ctx) {
                              resolve(ev.target?.result as string);
                              return;
                            }
                            ctx.drawImage(img, 0, 0, w, h);
                            resolve(canvas.toDataURL('image/jpeg', 0.8));
                          };
                          img.onerror = () => resolve(ev.target?.result as string);
                          img.src = ev.target?.result as string;
                        };
                        reader.onerror = reject;
                        reader.readAsDataURL(file);
                      });

                      const targetId = player.id || currentUser?.uid;
                      if (!targetId) return;

                      await setDoc(doc(db, "players", targetId), {
                        photoUrl: photoBase64,
                        id: targetId,
                        updatedAt: new Date().toISOString()
                      }, { merge: true });

                      if (currentUser?.uid && targetId !== currentUser.uid) {
                        await setDoc(doc(db, "players", currentUser.uid), {
                          photoUrl: photoBase64,
                          updatedAt: new Date().toISOString()
                        }, { merge: true }).catch(() => {});
                      }

                      if (auth.currentUser) {
                        await updateProfile(auth.currentUser, { photoURL: photoBase64 }).catch(() => {});
                      }

                      const saved = localStorage.getItem('oa_preview_user');
                      if (saved) {
                        try {
                          const parsed = JSON.parse(saved);
                          parsed.photoURL = photoBase64;
                          localStorage.setItem('oa_preview_user', JSON.stringify(parsed));
                        } catch {}
                      }
                      alert("Foto de perfil alterada com sucesso!");
                    } catch (err) {
                      console.error("Erro ao salvar foto de perfil:", err);
                      alert("Erro ao salvar a foto de perfil. Tente novamente.");
                    } finally {
                      setIsUploading(false);
                    }
                  }}
                />
              </div>

              <h3 className="font-headline-sm text-lg text-navy-deep font-bold mt-2 break-words text-center max-w-full">
                {player.name}
              </h3>
              <span className="text-xs text-on-surface-variant font-medium mt-0.5">
                {player.position}{isAdm ? ` · ${player.playerType === 'mensalista' ? 'Mensalista VIP' : 'Avulso'}` : ''}
              </span>

              <div className="grid grid-cols-2 divide-x divide-navy-deep/10 w-full pt-3 mt-3 border-t border-navy-deep/10 tabular-nums">
                <div className="py-1 text-center">
                  <span className="font-scoreboard-num text-3xl text-navy-deep leading-none block">{player.goals || 0}</span>
                  <span className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider mt-1 block">Gols</span>
                </div>
                <div className="py-1 text-center">
                  <span className="font-scoreboard-num text-3xl text-primary-container leading-none block">{player.assists || 0}</span>
                  <span className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider mt-1 block">Assists</span>
                </div>
              </div>

              {/* PENDÊNCIA DE MULTA DO ATLETA */}
              {hasFine && (
                <div className="w-full mt-4 p-3.5 rounded-xl bg-primary-container/[0.05] border border-primary-container/30 text-left flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 tabular-nums">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-primary-container flex items-center gap-1">
                      <span className="material-symbols-outlined text-[15px]">gavel</span>
                      <span>Multa Pendente</span>
                    </span>
                    <span className="font-scoreboard-num text-lg font-bold text-primary-container">
                      R$ {fineVal},00
                    </span>
                  </div>
                  <p className="text-xs text-navy-deep leading-snug">
                    {player.fineReason || 'Multa regulamentar por ausência na lista ou desistência fora do prazo.'}
                  </p>
                  <p className="text-[11px] text-on-surface-variant leading-snug">
                    Você pode quitar separadamente via Pix agora mesmo, sem precisar confirmar presença na próxima pelada.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsPixFineOpen(true)}
                    className="w-full mt-1 min-h-[42px] py-2 px-3 rounded-xl font-headline-sm text-xs font-bold bg-primary-container hover:bg-[#c80510] text-white flex items-center justify-center gap-1.5 active:scale-95 transition-all tabular-nums"
                  >
                    <PixIcon className="w-4 h-4" color="#ffffff" />
                    <span>Pagar Multa no Pix (R$ {fineVal},00)</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Edits & Controls */}
        <div className="md:col-span-7 flex flex-col gap-3.5">
          {/* Dados do Atleta */}
          <section className="w-full bg-white p-4 sm:p-5 rounded-2xl border border-navy-deep/12 shadow-[0_2px_12px_rgba(0,58,117,0.04)] space-y-4">
            <div className="flex items-center gap-2 pb-2.5 border-b border-navy-deep/8">
              <span className="material-symbols-outlined text-navy-deep text-[20px]">badge</span>
              <h4 className="font-label-caps text-xs text-navy-deep font-bold uppercase tracking-wider">Dados do Atleta</h4>
            </div>

            <div className="space-y-1">
              <label className="font-label-md text-[11px] font-bold text-on-surface-variant uppercase tracking-wider block">Nome de guerra</label>
              <input
                type="text"
                value={editedName}
                onChange={(e) => setEditedName(e.target.value)}
                className="w-full h-11 bg-surface-container-low/70 border border-navy-deep/12 rounded-xl px-3.5 font-semibold text-navy-deep text-sm focus:bg-white focus:border-navy-deep/40 outline-none transition-colors"
              />
            </div>

            <div className="space-y-1">
              <label className="font-label-md text-[11px] font-bold text-on-surface-variant uppercase tracking-wider block">Posição em campo</label>
              <select
                value={editedPosition}
                onChange={(e) => setEditedPosition(e.target.value)}
                className="w-full h-11 bg-surface-container-low/70 border border-navy-deep/12 rounded-xl px-3.5 font-semibold text-navy-deep text-sm focus:bg-white focus:border-navy-deep/40 outline-none transition-colors cursor-pointer"
              >
                <option value="Goleiro">Goleiro</option>
                <option value="Zagueiro">Zagueiro</option>
                <option value="Volante">Volante</option>
                <option value="Meia">Meia</option>
                <option value="Atacante">Atacante</option>
              </select>
            </div>

            {isAdm && (
              <div className="space-y-1">
                <label className="font-label-md text-[11px] font-bold text-on-surface-variant uppercase tracking-wider block">Categoria de cobrança</label>
                <select
                  value={editedPlayerType}
                  onChange={(e) => setEditedPlayerType(e.target.value as any)}
                  className="w-full h-11 bg-surface-container-low/70 border border-navy-deep/12 rounded-xl px-3.5 font-semibold text-navy-deep text-sm focus:bg-white focus:border-navy-deep/40 outline-none transition-colors cursor-pointer"
                >
                  <option value="avulso">Avulso (Paga por jogo)</option>
                  <option value="mensalista">Mensalista VIP (Plano Fixo)</option>
                </select>
              </div>
            )}

            {isDirty && (
              <button
                type="button"
                onClick={async () => {
                  if (!editedName.trim()) {
                    return alert("O nome não pode ficar em branco.");
                  }
                  setIsSaving(true);
                  try {
                    const targetId = player.id || currentUser?.uid;
                    if (!targetId) throw new Error("ID do atleta não encontrado");

                    const updates: any = {
                      id: targetId,
                      name: editedName.trim(),
                      position: editedPosition,
                      updatedAt: new Date().toISOString()
                    };

                    if (isAdm) {
                      updates.playerType = editedPlayerType;
                    }

                    if (player.email || currentUser?.email) {
                      updates.email = player.email || currentUser?.email;
                    }

                    await setDoc(doc(db, "players", targetId), updates, { merge: true });

                    if (currentUser?.uid && targetId !== currentUser.uid) {
                      await setDoc(doc(db, "players", currentUser.uid), updates, { merge: true }).catch(() => {});
                    }

                    if (auth.currentUser) {
                      await updateProfile(auth.currentUser, { displayName: editedName.trim() }).catch(() => {});
                    }

                    const saved = localStorage.getItem('oa_preview_user');
                    if (saved) {
                      try {
                        const parsed = JSON.parse(saved);
                        parsed.displayName = editedName.trim();
                        localStorage.setItem('oa_preview_user', JSON.stringify(parsed));
                      } catch {}
                    }

                    try {
                      const cached = localStorage.getItem('oa_real_players_cache');
                      if (cached) {
                        const parsed = JSON.parse(cached);
                        if (Array.isArray(parsed)) {
                          const updatedList = parsed.map((p: any) =>
                            (p.id === targetId || p.id === currentUser?.uid)
                              ? { ...p, name: editedName.trim(), position: editedPosition, playerType: editedPlayerType }
                              : p
                          );
                          localStorage.setItem('oa_real_players_cache', JSON.stringify(updatedList));
                        }
                      }
                    } catch {}

                    alert("Perfil atualizado com sucesso!");
                  } catch (err) {
                    console.error("Erro ao salvar perfil:", err);
                    alert("Erro ao atualizar dados. Verifique sua conexão e tente novamente.");
                  } finally {
                    setIsSaving(false);
                  }
                }}
                disabled={isSaving}
                className="w-full min-h-[46px] py-3 bg-primary-container hover:bg-[#c80510] text-white font-headline-sm text-sm font-bold tracking-wide rounded-xl active:scale-[0.98] transition-all"
              >
                {isSaving ? 'SALVANDO...' : 'SALVAR ALTERAÇÕES'}
              </button>
            )}
          </section>

          <PWAInstallButton variant="banner" />

          {/* Notificações */}
          <section className="w-full bg-white p-4 sm:p-5 rounded-2xl border border-navy-deep/12 shadow-[0_2px_12px_rgba(0,58,117,0.04)] flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-navy-deep/8 flex items-center justify-center text-navy-deep shrink-0">
                  <span className="material-symbols-outlined text-[21px]">notifications</span>
                </div>
                <div className="min-w-0">
                  <h5 className="font-headline-sm text-sm text-navy-deep font-bold truncate">Notificações no Celular &amp; PC</h5>
                  <p className="font-body-sm text-xs text-on-surface-variant">
                    {notifStatus === 'granted' ? 'Ativadas para convocações' : 'Desativadas no navegador'}
                  </p>
                </div>
              </div>

              {notifStatus !== 'granted' ? (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await requestNotificationPermission(currentUser?.uid || player.id, player.id);
                    setNotifStatus(res ? 'granted' : 'denied');
                    getBackgroundDiagnostics().then(setBgDiagnostics).catch(() => {});
                  }}
                  className="min-h-[38px] px-3.5 py-1.5 bg-primary-container hover:bg-[#c80510] text-white rounded-xl font-label-md text-xs font-bold active:scale-95 shrink-0"
                >
                  Ativar
                </button>
              ) : (
                <span className="text-xs font-bold text-emerald-700 shrink-0">
                  Ativo
                </span>
              )}
            </div>

            {bgDiagnostics && (
              <div className="p-3 rounded-xl bg-surface-container-low/80 border border-navy-deep/8 flex flex-col gap-1 text-[11px]">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-bold text-navy-deep">Segundo plano:</span>
                  <span className={`font-bold ${bgDiagnostics.hasPushSubscription ? 'text-emerald-700' : 'text-amber-700'}`}>
                    {bgDiagnostics.hasPushSubscription ? 'Conectado' : 'Reativar inscrição'}
                  </span>
                </div>
                <div className="text-on-surface-variant leading-snug">
                  App instalado: <strong>{bgDiagnostics.isStandalonePWA ? 'Sim (PWA)' : 'Navegador'}</strong>
                  {' · '}
                  Service Worker: <strong>{bgDiagnostics.hasServiceWorker ? 'Ativo' : 'Pendente'}</strong>
                </div>
                <p className="text-[11px] text-on-surface-variant/85 leading-snug">
                  {bgDiagnostics.isIOS
                    ? 'No iPhone/iPad, adicione o site à Tela de Início para receber alertas com o app fechado.'
                    : 'No Android/PC, mantenha a bateria em "Sem restrições" para não atrasar alertas.'}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  sendPushNotification(
                    "⚽ TESTE DE NOTIFICAÇÃO!",
                    "Notificação oficial funcionando perfeitamente no seu dispositivo!"
                  );
                }}
                className="w-full min-h-[40px] py-2 px-3 bg-surface-container-low hover:bg-surface-container border border-navy-deep/12 rounded-xl text-xs font-bold text-navy-deep flex items-center justify-center gap-1.5 active:scale-95 transition-all"
              >
                <span className="material-symbols-outlined text-[16px]">vibration</span>
                <span>Testar Agora</span>
              </button>

              <button
                type="button"
                disabled={isTestingBgPush}
                onClick={async () => {
                  setIsTestingBgPush(true);
                  setBgTestFeedback('Agendado para 5s. Minimize ou feche o app para testar.');
                  const uid = currentUser?.uid || player.id;
                  const result = await testBackgroundPush(uid, player.id, 5);
                  setIsTestingBgPush(false);
                  if (result.ok) {
                    setBgTestFeedback('Push enviado em segundo plano. Confira suas notificações.');
                    setNotifStatus(getNotificationStatus());
                    getBackgroundDiagnostics().then(setBgDiagnostics).catch(() => {});
                  } else {
                    setBgTestFeedback(result.error || 'Não foi possível concluir o teste em background.');
                  }
                }}
                className="w-full min-h-[40px] py-2 px-3 bg-navy-deep hover:bg-[#002e5e] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[16px]">notifications_active</span>
                <span>{isTestingBgPush ? 'Enviando em 5s...' : 'Testar App Fechado (5s)'}</span>
              </button>
            </div>

            {bgTestFeedback && (
              <p className="text-xs font-medium text-navy-deep bg-surface-container-low border border-navy-deep/12 rounded-xl px-3 py-2 leading-snug">
                {bgTestFeedback}
              </p>
            )}
          </section>

          {/* DIRETORIA: TEMA NATALINO */}
          {isAdm && (
            <section className="w-full bg-white p-4 sm:p-5 rounded-2xl border border-navy-deep/12 shadow-[0_2px_12px_rgba(0,58,117,0.04)] flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-navy-deep/8 text-navy-deep flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[21px]">celebration</span>
                  </div>
                  <div className="min-w-0">
                    <h5 className="font-headline-sm text-sm text-navy-deep font-bold">
                      Tema Natalino de Dezembro
                    </h5>
                    <p className="font-body-sm text-xs text-on-surface-variant leading-tight">
                      Gorro no escudo, neve suave e clima festivo de fim de ano.
                    </p>
                  </div>
                </div>

                <span className={`text-[11px] font-bold uppercase tracking-wider shrink-0 ${
                  isChristmasThemeActive ? 'text-primary-container' : 'text-on-surface-variant'
                }`}>
                  {isChristmasThemeActive ? 'Ativo' : 'Desligado'}
                  {christmasThemeMode === 'auto' ? ' (Auto)' : christmasThemeMode === 'enabled' ? ' (Teste)' : ''}
                </span>
              </div>

              <div className="pt-2.5 border-t border-navy-deep/8 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={isUpdatingChristmas}
                  onClick={async () => {
                    setIsUpdatingChristmas(true);
                    try {
                      await setDoc(doc(db, "settings", "system"), {
                        christmasThemeMode: 'enabled',
                        updatedAt: new Date().toISOString()
                      }, { merge: true });
                    } catch {
                      alert("Erro ao ativar tema natalino.");
                    } finally {
                      setIsUpdatingChristmas(false);
                    }
                  }}
                  className={`min-h-[40px] py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer ${
                    christmasThemeMode === 'enabled'
                      ? 'bg-primary-container text-white'
                      : 'bg-surface-container-low hover:bg-surface-container text-navy-deep border border-navy-deep/12'
                  }`}
                >
                  <span>Forçar Ativo</span>
                </button>

                <button
                  type="button"
                  disabled={isUpdatingChristmas}
                  onClick={async () => {
                    setIsUpdatingChristmas(true);
                    try {
                      await setDoc(doc(db, "settings", "system"), {
                        christmasThemeMode: 'auto',
                        updatedAt: new Date().toISOString()
                      }, { merge: true });
                    } catch {
                      alert("Erro ao configurar modo automático.");
                    } finally {
                      setIsUpdatingChristmas(false);
                    }
                  }}
                  className={`min-h-[40px] py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer ${
                    christmasThemeMode === 'auto'
                      ? 'bg-navy-deep text-white'
                      : 'bg-surface-container-low hover:bg-surface-container text-navy-deep border border-navy-deep/12'
                  }`}
                >
                  <span>Automático (Dez)</span>
                </button>

                <button
                  type="button"
                  disabled={isUpdatingChristmas}
                  onClick={async () => {
                    setIsUpdatingChristmas(true);
                    try {
                      await setDoc(doc(db, "settings", "system"), {
                        christmasThemeMode: 'disabled',
                        updatedAt: new Date().toISOString()
                      }, { merge: true });
                    } catch {
                      alert("Erro ao desativar tema natalino.");
                    } finally {
                      setIsUpdatingChristmas(false);
                    }
                  }}
                  className={`min-h-[40px] py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer ${
                    christmasThemeMode === 'disabled'
                      ? 'bg-slate-700 text-white'
                      : 'bg-surface-container-low hover:bg-surface-container text-navy-deep border border-navy-deep/12'
                  }`}
                >
                  <span>Desativar</span>
                </button>
              </div>
            </section>
          )}

          {/* MASTER ADMIN: MODO MANUTENÇÃO */}
          {isMaster && (
            <section className="w-full bg-white p-4 sm:p-5 rounded-2xl border border-navy-deep/12 shadow-[0_2px_12px_rgba(0,58,117,0.04)] flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-navy-deep/8 text-navy-deep flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[21px]">engineering</span>
                  </div>
                  <div className="min-w-0">
                    <h5 className="font-headline-sm text-sm text-navy-deep font-bold">
                      Modo Manutenção
                    </h5>
                    <p className="font-body-sm text-xs text-on-surface-variant leading-tight">
                      Bloqueia o acesso para atletas comuns e exibe tela de manutenção.
                    </p>
                  </div>
                </div>

                <span className={`text-[11px] font-bold uppercase tracking-wider shrink-0 ${
                  isMaintenance ? 'text-primary-container' : 'text-on-surface-variant'
                }`}>
                  {isMaintenance ? 'Ativado' : 'Desativado'}
                </span>
              </div>

              <div className="pt-2.5 border-t border-navy-deep/8 flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  disabled={isTogglingMaintenance}
                  onClick={async () => {
                    const nextState = !isMaintenance;
                    const confirmText = nextState
                      ? "Deseja ATIVAR O MODO MANUTENÇÃO? Apenas diretores poderão mexer no aplicativo."
                      : "Deseja DESATIVAR O MODO MANUTENÇÃO e liberar o aplicativo para todos?";
                    if (!confirm(confirmText)) return;

                    setIsTogglingMaintenance(true);
                    try {
                      await setDoc(doc(db, "settings", "system"), {
                        isMaintenance: nextState,
                        updatedAt: new Date().toISOString()
                      }, { merge: true });
                      alert(nextState ? "Modo de Manutenção ATIVADO!" : "Modo de Manutenção DESATIVADO!");
                    } catch (e) {
                      alert("Erro ao alterar modo de manutenção.");
                    } finally {
                      setIsTogglingMaintenance(false);
                    }
                  }}
                  className={`flex-1 min-h-[42px] py-2.5 px-4 rounded-xl font-headline-sm text-xs uppercase tracking-wide font-bold active:scale-95 transition-all flex items-center justify-center gap-2 ${
                    isMaintenance
                      ? 'bg-navy-deep text-white hover:bg-[#002e5e]'
                      : 'bg-primary-container text-white hover:bg-[#c80510]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {isMaintenance ? 'lock_open' : 'lock'}
                  </span>
                  <span>{isMaintenance ? 'Desativar Manutenção' : 'Ativar Manutenção'}</span>
                </button>

                {onPreviewMaintenance && (
                  <button
                    type="button"
                    onClick={onPreviewMaintenance}
                    className="min-h-[42px] py-2.5 px-4 rounded-xl bg-surface-container-low hover:bg-surface-container text-navy-deep font-headline-sm text-xs uppercase tracking-wide font-bold active:scale-95 transition-all flex items-center justify-center gap-1.5 border border-navy-deep/12"
                    title="Veja exatamente como os atletas visualizam a tela de manutenção"
                  >
                    <span className="material-symbols-outlined text-[18px]">visibility</span>
                    <span>Ver Tela</span>
                  </button>
                )}
              </div>
            </section>
          )}

          {/* MASTER ADMIN: TEMPORADA & ARQUIVO HISTÓRICO */}
          {isMaster && (
            <section className="w-full bg-white p-4 sm:p-5 rounded-2xl border border-navy-deep/12 shadow-[0_2px_12px_rgba(0,58,117,0.04)] flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-primary-container/10 text-primary-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[21px]">inventory_2</span>
                  </div>
                  <div className="min-w-0">
                    <h5 className="font-headline-sm text-sm text-navy-deep font-bold">
                      Temporada &amp; Arquivo Histórico
                    </h5>
                    <p className="font-body-sm text-xs text-on-surface-variant leading-tight">
                      Arquiva artilharia, partidas, despesas, comprovantes e capa antes da próxima temporada.
                    </p>
                  </div>
                </div>

                <span className="text-[11px] font-bold uppercase tracking-wider text-navy-deep bg-navy-deep/8 px-2.5 py-1 rounded-md tabular-nums">
                  Ativa: {activeSeason}
                </span>
              </div>

              {archivedSeasons.length > 0 && (
                <p className="text-xs text-on-surface-variant tabular-nums">
                  Arquivadas: <strong className="text-navy-deep">{archivedSeasons.join(', ')}</strong>
                </p>
              )}

              <div className="pt-2.5 border-t border-navy-deep/8 flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => setIsSeasonModalOpen(true)}
                  className="flex-1 min-h-[42px] py-2.5 px-4 rounded-xl bg-primary-container hover:bg-[#c80510] text-white font-headline-sm text-xs uppercase tracking-wide font-bold active:scale-95 transition-all flex items-center justify-center gap-1.5 tabular-nums"
                >
                  <span className="material-symbols-outlined text-[18px]">inventory_2</span>
                  <span>Arquivar {activeSeason} e Abrir {activeSeason + 1}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPageChange(Page.Ranking)}
                  className="min-h-[42px] py-2.5 px-4 rounded-xl bg-surface-container-low hover:bg-surface-container text-navy-deep font-headline-sm text-xs uppercase tracking-wide font-bold active:scale-95 transition-all flex items-center justify-center gap-1.5 border border-navy-deep/12"
                >
                  <span className="material-symbols-outlined text-[18px]">emoji_events</span>
                  <span>Ver Artilharia</span>
                </button>
              </div>
            </section>
          )}
        </div>
      </div>

      {/* MODAL PIX PARA PAGAMENTO EXCLUSIVO DA MULTA */}
      <PixPaymentModal
        isOpen={isPixFineOpen}
        onClose={() => setIsPixFineOpen(false)}
        player={player}
        match={null}
        prices={prices}
        pixConfig={pixConfig}
        initialPaymentMode="multa_only"
      />

      {/* MODAL DE ARQUIVAMENTO DE TEMPORADA (MASTER ADMIN) */}
      {isMaster && currentUser?.uid && (
        <SeasonArchiveModal
          isOpen={isSeasonModalOpen}
          fromYear={activeSeason}
          toYear={activeSeason + 1}
          players={players}
          adminUser={{
            uid: currentUser.uid,
            email: currentUser.email,
            displayName: currentUser.displayName || player.name
          }}
          existingArchivedSeasons={archivedSeasons}
          onClose={() => setIsSeasonModalOpen(false)}
          onComplete={async (res) => {
            setIsSeasonModalOpen(false);
            alert(
              `🏆 Temporada ${activeSeason} arquivada com sucesso!\n\n` +
              `• ${res.archivedDocsCount} documentos salvos em seasons/${activeSeason}\n` +
              `• ${res.resetPlayersCount} perfis de atletas atualizados\n` +
              `• Temporada ${activeSeason + 1} está pronta para começar zerada!`
            );
            onPageChange(Page.Ranking);
          }}
        />
      )}
    </div>
  );
};

export default Profile;
