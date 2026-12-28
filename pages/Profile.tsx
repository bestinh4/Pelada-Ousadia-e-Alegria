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
    <div className="flex flex-col w-full max-w-3xl mx-auto pb-6 gap-4 animate-fade-in">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        {/* Left Column: Player Card */}
        <div className="md:col-span-5 flex flex-col items-center">
          <div className="w-full bg-surface-container-lowest rounded-2xl p-4 sm:p-5 flex flex-col items-center text-center shadow-xs relative overflow-hidden border border-surface-container-high/50">
            {/* Top Bar inside Card: Badge + Logout */}
            <div className="w-full flex items-center justify-between mb-1">
              <span className="bg-secondary-fixed text-on-secondary-fixed text-[10px] px-2.5 py-1 rounded-full uppercase tracking-wider font-bold">
                {isAdm ? 'DIRETORIA' : 'ATLETA'}
              </span>
              <button 
                onClick={async () => {
                  try { await logout(); } catch {}
                  if (onLogout) onLogout();
                }} 
                className="h-8 px-2.5 rounded-lg bg-surface-container-low hover:bg-error/10 text-error font-headline-sm text-xs font-bold flex items-center gap-1 border border-surface-container-high/60 active:scale-95 transition-all"
                title="Sair da Conta"
              >
                <span className="material-symbols-outlined text-[16px]">logout</span>
                <span>SAIR</span>
              </button>
            </div>

            <div className="relative my-2">
              <div 
                className={`w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border-4 ${isAdm ? 'border-primary-container ring-4 ring-primary-container/20' : 'border-surface-container-low'} shadow-md overflow-hidden relative z-10 bg-surface-container cursor-pointer`} 
                onClick={() => fileInputRef.current?.click()}
              >
                <img src={player.photoUrl} className="w-full h-full object-cover" alt="" referrerPolicy="no-referrer" />
                {isUploading && (
                  <div className="absolute inset-0 bg-navy-deep/60 backdrop-blur-xs flex items-center justify-center">
                    <div className="w-7 h-7 border-3 border-canvas-white border-t-transparent rounded-full animate-spin"></div>
                  </div>
                )}
              </div>
              <button 
                onClick={() => fileInputRef.current?.click()} 
                className="absolute -bottom-2 -right-2 w-8 h-8 bg-navy-deep text-on-secondary rounded-xl flex items-center justify-center z-20 shadow-md active:scale-95 transition-all"
                title="Alterar Foto"
              >
                <span className="material-symbols-outlined text-[16px]">add_a_photo</span>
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

            <h3 className="font-headline-sm text-base text-navy-deep font-bold mt-1 break-words text-center max-w-full">
              {player.name}
            </h3>
            <span className="text-xs text-outline font-medium mt-0.5">
              {player.position}{isAdm ? ` • ${player.playerType === 'mensalista' ? 'Mensalista VIP' : 'Avulso'}` : ''}
            </span>

            <div className="grid grid-cols-2 gap-2 w-full pt-3 mt-3 border-t border-surface-container-high/40">
               <div className="bg-surface-container-low rounded-xl p-2.5 text-center">
                  <span className="text-[10px] font-bold text-outline uppercase block">GOLS</span>
                  <span className="font-scoreboard-num text-3xl text-navy-deep leading-none">{player.goals || 0}</span>
               </div>
               <div className="bg-primary-fixed/20 rounded-xl p-2.5 text-center">
                  <span className="text-[10px] font-bold text-primary-container uppercase block">ASSISTS</span>
                  <span className="font-scoreboard-num text-3xl text-primary-container leading-none">{player.assists || 0}</span>
               </div>
            </div>

            {/* PENDÊNCIA DE MULTA DO ATLETA & BOTÃO DE PAGAMENTO SEPARADO */}
            {hasFine && (
              <div className="w-full mt-3 p-3.5 rounded-2xl bg-red-50 border-2 border-red-400/80 text-left flex flex-col gap-2 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-red-800 bg-red-200/80 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px]">gavel</span>
                    <span>Multa Pendente</span>
                  </span>
                  <span className="font-scoreboard-num text-base font-bold text-red-700">
                    R$ {fineVal},00
                  </span>
                </div>
                <p className="text-[11px] text-red-900 leading-snug">
                  {player.fineReason || 'Multa regulamentar por ausência na lista ou desistência fora do prazo.'}
                </p>
                <p className="text-[10px] text-red-700/90 leading-tight">
                  Você pode pagar sua multa separadamente via Pix agora mesmo, sem precisar confirmar presença na próxima pelada.
                </p>
                <button
                  type="button"
                  onClick={() => setIsPixFineOpen(true)}
                  className="w-full mt-1 min-h-[42px] py-2 px-3 rounded-xl font-headline-sm text-xs font-bold bg-red-600 hover:bg-red-700 text-white shadow-sm flex items-center justify-center gap-1.5 active:scale-95 transition-all shadow-red-600/25"
                >
                  <PixIcon className="w-4 h-4" color="#ffffff" />
                  <span>Pagar Multa no Pix (R$ {fineVal},00)</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Edits */}
        <div className="md:col-span-7 flex flex-col gap-space-sm">
          <div className="w-full bg-surface-container-lowest p-space-md rounded-2xl shadow-sm space-y-4 border border-surface-container-high/40">
            <div className="flex items-center gap-2 pb-2 border-b border-surface-container-high/40">
              <span className="material-symbols-outlined text-secondary text-[20px]">badge</span>
              <h4 className="font-label-caps text-label-caps text-navy-deep uppercase tracking-wider">DADOS DO ATLETA</h4>
            </div>

            <div className="space-y-1">
              <label className="font-label-md text-label-md text-outline block">NOME DE GUERRA</label>
              <input 
                type="text" 
                value={editedName} 
                onChange={(e) => setEditedName(e.target.value)} 
                className="w-full h-11 bg-surface-container-low border border-surface-container-high rounded-xl px-3 font-semibold text-navy-deep text-body-md focus:bg-canvas-white outline-none transition-all" 
              />
            </div>

            <div className="space-y-1">
              <label className="font-label-md text-label-md text-outline block">POSIÇÃO EM CAMPO</label>
              <select 
                value={editedPosition} 
                onChange={(e) => setEditedPosition(e.target.value)} 
                className="w-full h-11 bg-surface-container-low border border-surface-container-high rounded-xl px-3 font-semibold text-navy-deep text-body-md focus:bg-canvas-white outline-none transition-all cursor-pointer"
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
                <label className="font-label-md text-label-md text-outline block">CATEGORIA DE COBRANÇA</label>
                <select 
                  value={editedPlayerType} 
                  onChange={(e) => setEditedPlayerType(e.target.value as any)} 
                  className="w-full h-11 bg-surface-container-low border border-surface-container-high rounded-xl px-3 font-semibold text-navy-deep text-body-md focus:bg-canvas-white outline-none transition-all cursor-pointer"
                >
                  <option value="avulso">Avulso (Paga por jogo)</option>
                  <option value="mensalista">Mensalista VIP (Plano Fixo)</option>
                </select>
              </div>
            )}

            {isDirty && (
              <button 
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

                    // 1. Salvar no Firestore usando setDoc com merge para não falhar se for documento novo
                    await setDoc(doc(db, "players", targetId), updates, { merge: true });

                    // Se player.id for diferente do user.uid, sincroniza também em user.uid
                    if (currentUser?.uid && targetId !== currentUser.uid) {
                      await setDoc(doc(db, "players", currentUser.uid), updates, { merge: true }).catch(() => {});
                    }

                    // 2. Se o usuário estiver autenticado no Firebase Auth, atualiza displayName
                    if (auth.currentUser) {
                      await updateProfile(auth.currentUser, { displayName: editedName.trim() }).catch(() => {});
                    }

                    // 3. Atualizar no localStorage caso esteja em modo direto/preview
                    const saved = localStorage.getItem('oa_preview_user');
                    if (saved) {
                      try {
                        const parsed = JSON.parse(saved);
                        parsed.displayName = editedName.trim();
                        localStorage.setItem('oa_preview_user', JSON.stringify(parsed));
                      } catch {}
                    }

                    // 4. Atualizar cache local de atletas para refletir a nova posição imediatamente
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
                className="w-full py-3 bg-gradient-to-r from-primary-container to-primary-bright text-on-primary font-headline-sm text-headline-sm rounded-xl shadow-md active:scale-95 transition-transform"
              >
                {isSaving ? 'SALVANDO...' : 'SALVAR ALTERAÇÕES'}
              </button>
            )}
          </div>

          {/* Banner de Instalação PWA (exibido apenas para quem ainda não instalou) */}
          <PWAInstallButton variant="banner" />

          {/* Notifications Card */}
          <div className="w-full bg-surface-container-lowest p-space-md rounded-2xl shadow-sm border border-surface-container-high/40 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-secondary/10 flex items-center justify-center text-secondary">
                  <span className="material-symbols-outlined text-[22px]">notifications</span>
                </div>
                <div>
                  <h5 className="font-headline-sm text-headline-sm text-navy-deep">Notificações no Celular & PC</h5>
                  <p className="font-body-sm text-body-sm text-outline">
                    {notifStatus === 'granted' ? 'Ativadas para convocações' : 'Desativadas no navegador'}
                  </p>
                </div>
              </div>

              {notifStatus !== 'granted' ? (
                <button 
                  onClick={async () => {
                    const res = await requestNotificationPermission(currentUser?.uid || player.id, player.id);
                    setNotifStatus(res ? 'granted' : 'denied');
                    getBackgroundDiagnostics().then(setBgDiagnostics).catch(() => {});
                  }}
                  className="px-3 py-1.5 bg-navy-deep text-on-secondary rounded-lg font-label-md text-label-md active:scale-95"
                >
                  Ativar
                </button>
              ) : (
                <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">check_circle</span>
                  Ativo
                </span>
              )}
            </div>

            {/* Diagnóstico de Segundo Plano */}
            {bgDiagnostics && (
              <div className="p-2.5 rounded-xl bg-surface-container-low border border-surface-container-high/50 flex flex-col gap-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-bold text-navy-deep">Status em Segundo Plano:</span>
                  <span className={`font-bold ${bgDiagnostics.hasPushSubscription ? 'text-emerald-700' : 'text-amber-700'}`}>
                    {bgDiagnostics.hasPushSubscription ? '✅ Push em Background Conectado' : '⚠️ Reativar Inscrição Push'}
                  </span>
                </div>
                <div className="text-outline leading-snug">
                  • Modo App Instalado: <strong>{bgDiagnostics.isStandalonePWA ? 'Sim (PWA)' : 'Navegador'}</strong>
                  {' · '}
                  Service Worker: <strong>{bgDiagnostics.hasServiceWorker ? 'Ativo' : 'Pendente'}</strong>
                </div>
                <p className="text-[10px] text-outline leading-tight">
                  {bgDiagnostics.isIOS
                    ? 'No iPhone/iPad, para receber notificações com o app fechado, adicione o site à Tela de Início (Compartilhar → Adicionar à Tela de Início).'
                    : 'No Android/PC, instale o app e mantenha Bateria em "Sem restrições" para nunca atrasar alertas com a tela apagada.'}
                </p>
              </div>
            )}

            {/* Test button for mobile validation */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                onClick={() => {
                  sendPushNotification(
                    "⚽ TESTE DE NOTIFICAÇÃO!",
                    "Notificação oficial funcionando perfeitamente no seu dispositivo!"
                  );
                }}
                className="w-full py-2 px-3 bg-surface-container hover:bg-surface-container-high rounded-xl text-xs font-bold text-navy-deep flex items-center justify-center gap-1.5 active:scale-95 transition-all"
              >
                <span className="material-symbols-outlined text-[16px]">vibration</span>
                <span>Testar Agora</span>
              </button>

              <button
                type="button"
                disabled={isTestingBgPush}
                onClick={async () => {
                  setIsTestingBgPush(true);
                  setBgTestFeedback('⏳ Agendado para daqui a 5s! Minimize ou feche o app agora para testar...');
                  const uid = currentUser?.uid || player.id;
                  const result = await testBackgroundPush(uid, player.id, 5);
                  setIsTestingBgPush(false);
                  if (result.ok) {
                    setBgTestFeedback('✅ Push enviado em segundo plano! Confira a barra de notificações.');
                    setNotifStatus(getNotificationStatus());
                    getBackgroundDiagnostics().then(setBgDiagnostics).catch(() => {});
                  } else {
                    setBgTestFeedback(`⚠️ ${result.error || 'Não foi possível concluir o teste em background.'}`);
                  }
                }}
                className="w-full py-2 px-3 bg-navy-deep hover:opacity-95 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[16px]">notifications_active</span>
                <span>{isTestingBgPush ? 'Enviando em 5s...' : 'Testar App Fechado (5s)'}</span>
              </button>
            </div>

            {bgTestFeedback && (
              <p className="text-[11px] font-semibold text-navy-deep bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 leading-snug">
                {bgTestFeedback}
              </p>
            )}
          </div>

          {/* DIRETORIA / ADMIN: CONTROLE DO TEMA NATALINO DE DEZEMBRO */}
          {isAdm && (
            <div className="w-full bg-surface-container-lowest p-space-md rounded-2xl shadow-sm border border-emerald-500/40 relative overflow-hidden flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 to-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm text-xl">
                    🎅
                  </div>
                  <div className="min-w-0">
                    <h5 className="font-headline-sm text-headline-sm text-navy-deep font-bold flex items-center gap-1.5 flex-wrap">
                      <span>Tema Natalino de Dezembro</span>
                      <span className="text-[10px] uppercase font-bold bg-emerald-100 text-emerald-900 px-1.5 py-0.5 rounded">
                        DIRETORIA
                      </span>
                    </h5>
                    <p className="font-body-sm text-xs text-outline leading-tight mt-0.5">
                      Gorro no escudo 🎅, neve suave flutuando ❄️ e clima festivo de fim de ano para a galera.
                    </p>
                  </div>
                </div>

                <div className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider flex items-center gap-1 ${
                  isChristmasThemeActive
                    ? 'bg-gradient-to-r from-rose-600 to-emerald-600 text-white shadow-xs animate-pulse'
                    : 'bg-surface-container text-outline'
                }`}>
                  <span>{isChristmasThemeActive ? '🎄 ATIVO' : 'DESLIGADO'}</span>
                  {christmasThemeMode === 'auto' && <span className="text-[10px] opacity-80">(Auto)</span>}
                  {christmasThemeMode === 'enabled' && <span className="text-[10px] opacity-80">(Teste)</span>}
                </div>
              </div>

              {/* Botões de Ação para o ADM */}
              <div className="pt-2 border-t border-surface-container-high/40 flex flex-col gap-2">
                <p className="text-[11px] font-bold text-outline uppercase tracking-wider">
                  Configuração de Exibição:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer ${
                      christmasThemeMode === 'enabled'
                        ? 'bg-rose-600 text-white shadow-sm ring-2 ring-rose-400'
                        : 'bg-surface-container hover:bg-surface-container-high text-navy-deep'
                    }`}
                    title="Forçar o tema ativo imediatamente para testar ou antecipar o clima de Natal"
                  >
                    <span>🎄</span>
                    <span>Testar Agora</span>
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
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer ${
                      christmasThemeMode === 'auto'
                        ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-400'
                        : 'bg-surface-container hover:bg-surface-container-high text-navy-deep'
                    }`}
                    title="Ativa automaticamente em 1º de dezembro e desativa em 1º de janeiro"
                  >
                    <span>⚡</span>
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
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer ${
                      christmasThemeMode === 'disabled'
                        ? 'bg-slate-700 text-white shadow-sm ring-2 ring-slate-400'
                        : 'bg-surface-container hover:bg-surface-container-high text-navy-deep'
                    }`}
                    title="Manter desligado"
                  >
                    <span>✕</span>
                    <span>Desativar</span>
                  </button>
                </div>

                <div className="p-2.5 rounded-xl bg-surface-container-low text-[11px] text-outline flex items-center gap-2">
                  <span className="text-base">ℹ️</span>
                  <span>
                    {christmasThemeMode === 'enabled' && 'O tema está FORÇADO ATIVO para todos os usuários (modo de teste).'}
                    {christmasThemeMode === 'auto' && 'O tema entrará AUTOMATICAMENTE no dia 1º de dezembro e ficará ativo até 31 de dezembro.'}
                    {christmasThemeMode === 'disabled' && 'O tema está DESATIVADO e não será exibido mesmo em dezembro.'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* MASTER ADMIN: MODO MANUTENÇÃO */}
          {isMaster && (
            <div className="w-full bg-surface-container-lowest p-space-md rounded-2xl shadow-sm border border-amber-500/40 relative overflow-hidden flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-700 flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[22px]">engineering</span>
                  </div>
                  <div>
                    <h5 className="font-headline-sm text-headline-sm text-navy-deep font-bold flex items-center gap-1.5">
                      <span>Modo Manutenção</span>
                      <span className="text-[10px] uppercase font-bold bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded">
                        ADM MASTER
                      </span>
                    </h5>
                    <p className="font-body-sm text-xs text-outline leading-tight">
                      Bloqueia o acesso para atletas comuns e exibe tela de manutenção.
                    </p>
                  </div>
                </div>

                <div className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
                  isMaintenance 
                    ? 'bg-amber-600 text-white animate-pulse' 
                    : 'bg-surface-container text-outline'
                }`}>
                  {isMaintenance ? 'ATIVADO' : 'DESATIVADO'}
                </div>
              </div>

              <div className="pt-2 border-t border-surface-container-high/40 flex flex-col sm:flex-row gap-2">
                <button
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
                  className={`flex-1 py-2.5 px-4 rounded-xl font-headline-sm text-xs uppercase tracking-wider font-bold shadow-sm active:scale-95 transition-all flex items-center justify-center gap-2 ${
                    isMaintenance
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'bg-amber-600 text-white hover:bg-amber-700'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {isMaintenance ? 'lock_open' : 'lock'}
                  </span>
                  <span>{isMaintenance ? 'Desativar Manutenção (Liberar App)' : 'Ativar Modo Manutenção'}</span>
                </button>

                {onPreviewMaintenance && (
                  <button
                    type="button"
                    onClick={onPreviewMaintenance}
                    className="py-2.5 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high text-navy-deep font-headline-sm text-xs uppercase tracking-wider font-bold active:scale-95 transition-all flex items-center justify-center gap-1.5 border border-surface-container-high"
                    title="Veja exatamente como os atletas visualizam a tela de manutenção"
                  >
                    <span className="material-symbols-outlined text-[18px]">visibility</span>
                    <span>Ver Tela de Bloqueio</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* MASTER ADMIN: VIRADA DE TEMPORADA & ARQUIVO HISTÓRICO */}
          {isMaster && (
            <div className="w-full bg-surface-container-lowest p-space-md rounded-2xl shadow-sm border border-primary-container/35 relative overflow-hidden flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-primary-container/10 text-primary-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[22px]">inventory_2</span>
                  </div>
                  <div className="min-w-0">
                    <h5 className="font-headline-sm text-headline-sm text-navy-deep font-bold flex items-center gap-1.5 flex-wrap">
                      <span>Temporada & Arquivo Histórico</span>
                      <span className="text-[10px] uppercase font-bold bg-primary-fixed/40 text-primary-container px-1.5 py-0.5 rounded">
                        ADM MASTER
                      </span>
                    </h5>
                    <p className="font-body-sm text-xs text-outline leading-tight mt-0.5">
                      Arquiva artilharia, partidas, sessões, despesas, comprovantes e capa antes de abrir a próxima temporada zerada.
                    </p>
                  </div>
                </div>

                <span className="px-2.5 py-1 rounded-full text-xs font-bold uppercase bg-navy-deep text-white">
                  Ativa: {activeSeason}
                </span>
              </div>

              {archivedSeasons.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                  <span className="font-bold text-outline">Arquivadas:</span>
                  {archivedSeasons.map((yr) => (
                    <span key={yr} className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                      ✅ {yr}
                    </span>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-surface-container-high/40 flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => setIsSeasonModalOpen(true)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-primary-container to-primary-bright text-white font-headline-sm text-xs uppercase tracking-wider font-bold shadow-sm active:scale-95 transition-all flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[18px]">inventory_2</span>
                  <span>Arquivar {activeSeason} e Abrir {activeSeason + 1}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPageChange(Page.Ranking)}
                  className="py-2.5 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high text-navy-deep font-headline-sm text-xs uppercase tracking-wider font-bold active:scale-95 transition-all flex items-center justify-center gap-1.5 border border-surface-container-high"
                >
                  <span className="material-symbols-outlined text-[18px]">emoji_events</span>
                  <span>Ver Artilharia</span>
                </button>
              </div>
            </div>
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
