import { useEffect, useState } from 'react'
import {
  Moon,
  Sun,
  Globe,
  DollarSign,
  Lock,
  Bell,
  Eye,
  EyeOff,
  Trash2,
  AlertTriangle,
  Mail,
  KeyRound,
  CheckCircle2,
  Clock,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useStore } from '../lib/store'
import { Screen } from '../ui/Screen'
import { Card, Button, Input } from '../ui/primitives'
import { useLimparTodosLancamentos } from '../hooks/useData'
import { supabase } from '../lib/supabase'
import { obterUsuarioAuthAtual, signOut, type UsuarioAuthInfo } from '../lib/auth'
import {
  obterUrlRedirecionamentoAuth,
  traduzirErroAuth,
  validarEmail,
  validarSenha,
} from '../lib/authValidation'

export function ConfiguracoesPage() {
  const { darkMode, toggleDarkMode } = useStore()
  const [confirmModalOpen, setConfirmModalOpen] = useState(false)
  const [sucessoMsg, setSucessoMsg] = useState('')
  const { mutate: limparLancamentos, isPending } = useLimparTodosLancamentos()

  // Conta e Segurança (e-mail e senha)
  const [authInfo, setAuthInfo] = useState<UsuarioAuthInfo | null>(null)
  const [modalEmailOpen, setModalEmailOpen] = useState(false)
  const [novoEmail, setNovoEmail] = useState('')
  const [erroEmail, setErroEmail] = useState('')
  const [salvandoEmail, setSalvandoEmail] = useState(false)

  const [modalSenhaOpen, setModalSenhaOpen] = useState(false)
  const [novaSenha, setNovaSenha] = useState('')
  const [confirmarSenha, setConfirmarSenha] = useState('')
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [encerrarOutrasSessoes, setEncerrarOutrasSessoes] = useState(true)
  const [erroSenha, setErroSenha] = useState('')
  const [salvandoSenha, setSalvandoSenha] = useState(false)

  async function carregarAuthInfo() {
    const info = await obterUsuarioAuthAtual()
    setAuthInfo(info)
  }

  useEffect(() => {
    void carregarAuthInfo()
  }, [])

  function mostrarSucesso(texto: string) {
    setSucessoMsg(texto)
    setTimeout(() => setSucessoMsg(''), 6000)
  }

  const rows = [
    { icon: darkMode ? Moon : Sun, label: 'Tema escuro', toggle: true, value: darkMode, onChange: toggleDarkMode },
    { icon: Globe, label: 'Idioma', value: 'Português (BR)' },
    { icon: DollarSign, label: 'Moeda', value: 'BRL (R$)' },
    { icon: Lock, label: 'PIN de acesso', value: 'Configurar' },
    { icon: Bell, label: 'Notificações', value: 'Ativas' },
    { icon: Eye, label: 'Privacidade', value: 'Gerenciar' },
  ]

  function handleConfirmarLimpeza() {
    limparLancamentos(undefined, {
      onSuccess: () => {
        setConfirmModalOpen(false)
        mostrarSucesso('Todos os lançamentos foram apagados com sucesso!')
      },
    })
  }

  async function handleAlterarEmail(e: React.FormEvent) {
    e.preventDefault()
    setErroEmail('')

    const check = validarEmail(novoEmail)
    if (!check.valido) {
      setErroEmail(check.erro ?? 'Informe um endereço de e-mail válido.')
      return
    }

    if (authInfo?.email && check.emailNormalizado === authInfo.email.trim().toLowerCase()) {
      setErroEmail('O novo e-mail informado já é o e-mail atual da sua conta.')
      return
    }

    setSalvandoEmail(true)
    try {
      const { error } = await supabase.auth.updateUser(
        { email: check.emailNormalizado },
        { emailRedirectTo: obterUrlRedirecionamentoAuth('/configuracoes') },
      )
      if (error) throw error

      await carregarAuthInfo()
      setModalEmailOpen(false)
      setNovoEmail('')
      mostrarSucesso(
        `Solicitação enviada! Confirme a alteração clicando no link enviado para ${check.emailNormalizado} (e no e-mail atual, se solicitado). Seus dados financeiros permanecem preservados.`,
      )
    } catch (err: unknown) {
      setErroEmail(traduzirErroAuth(err, 'Não foi possível solicitar a alteração de e-mail.'))
    } finally {
      setSalvandoEmail(false)
    }
  }

  async function handleAlterarSenha(e: React.FormEvent) {
    e.preventDefault()
    setErroSenha('')

    const check = validarSenha(novaSenha, confirmarSenha)
    if (!check.valida) {
      setErroSenha(check.erro ?? 'Verifique os requisitos da nova senha.')
      return
    }

    setSalvandoSenha(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: novaSenha })
      if (error) throw error

      if (encerrarOutrasSessoes) {
        await signOut('others').catch(() => {})
      }

      setModalSenhaOpen(false)
      setNovaSenha('')
      setConfirmarSenha('')
      mostrarSucesso('Senha atualizada com sucesso!')
    } catch (err: unknown) {
      setErroSenha(traduzirErroAuth(err, 'Não foi possível atualizar sua senha.'))
    } finally {
      setSalvandoSenha(false)
    }
  }

  return (
    <Screen title="Configurações" onBack>
      <div className="space-y-4">
        {sucessoMsg && (
          <div className="p-3.5 bg-[var(--success)]/15 border border-[var(--success)]/30 rounded-xl text-xs sm:text-sm text-[var(--success)] flex items-start gap-2 animate-fade-in">
            <CheckCircle2 size={16} className="flex-shrink-0 mt-0.5" />
            <span className="leading-relaxed">{sucessoMsg}</span>
          </div>
        )}

        {/* Conta e Segurança */}
        <div>
          <h2 className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-muted)] mb-2 px-1">
            Conta e Segurança
          </h2>
          <Card padding="none">
            <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-[var(--border)]">
              <div className="flex items-start gap-3 min-w-0">
                <Mail size={18} className="text-[var(--primary)] mt-0.5 flex-shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="text-sm font-medium">E-mail de acesso</p>
                    {authInfo && (
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                          authInfo.emailConfirmado
                            ? 'bg-[var(--success)]/12 text-[var(--success)]'
                            : 'bg-[var(--warning)]/15 text-[var(--warning)]'
                        }`}
                      >
                        {authInfo.emailConfirmado ? <CheckCircle2 size={10} /> : <Clock size={10} />}
                        {authInfo.emailConfirmado ? 'Confirmado' : 'Aguardando confirmação'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                    {authInfo?.email ?? 'Carregando...'}
                  </p>
                  {authInfo?.novoEmailPendente && (
                    <p className="text-[11px] text-[var(--warning)] mt-1">
                      Novo e-mail pendente de confirmação: <strong>{authInfo.novoEmailPendente}</strong>
                    </p>
                  )}
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setNovoEmail('')
                  setErroEmail('')
                  setModalEmailOpen(true)
                }}
              >
                Alterar
              </Button>
            </div>

            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex items-start gap-3 min-w-0">
                <KeyRound size={18} className="text-[var(--primary)] mt-0.5 flex-shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium">Senha da conta</p>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Protegida por criptografia e recuperação por e-mail
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setNovaSenha('')
                  setConfirmarSenha('')
                  setErroSenha('')
                  setModalSenhaOpen(true)
                }}
              >
                Alterar
              </Button>
            </div>
          </Card>
        </div>

        <Card padding="none">
          {rows.map((r, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border)] last:border-0">
              <r.icon size={18} className="text-[var(--text-muted)]" />
              <span className="flex-1 text-sm">{r.label}</span>
              {'toggle' in r && r.toggle ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={r.value}
                  onClick={r.onChange}
                  className={`w-11 h-6 rounded-full transition-colors relative ${r.value ? 'bg-[var(--primary)]' : 'bg-[var(--bg-muted)]'}`}
                >
                  <span className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${r.value ? 'left-6' : 'left-1'}`} />
                </button>
              ) : (
                <span className="text-xs text-[var(--text-muted)]">{r.value}</span>
              )}
            </div>
          ))}
        </Card>

        <div className="pt-2">
          <h2 className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-muted)] mb-2 px-1">
            Gerenciamento de Dados
          </h2>
          <Card padding="none">
            <button
              type="button"
              onClick={() => setConfirmModalOpen(true)}
              className="w-full flex items-center gap-3 px-4 py-3.5 text-left text-sm text-[var(--danger)] hover:bg-[var(--danger)]/10 transition-colors rounded-2xl"
            >
              <Trash2 size={18} />
              <div className="flex-1">
                <p className="font-medium">Apagar todos os lançamentos</p>
                <p className="text-xs text-[var(--text-muted)] font-normal">
                  Exclui receitas, despesas, transferências e movimentações de cartões
                </p>
              </div>
            </button>
          </Card>
        </div>
      </div>

      {/* Modal: Alterar e-mail com preservação total dos dados */}
      {modalEmailOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setModalEmailOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Alterar e-mail da conta"
            onClick={e => e.stopPropagation()}
            className="bg-[var(--bg-elevated)] border border-[var(--border)] rounded-2xl p-5 max-w-md w-full space-y-4 shadow-xl animate-slide-up"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mail size={18} className="text-[var(--primary)]" />
                <h3 className="text-base font-bold">Alterar e-mail da conta</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalEmailOpen(false)}
                aria-label="Fechar"
                className="w-8 h-8 rounded-xl bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--text)] flex items-center justify-center"
              >
                <X size={16} />
              </button>
            </div>

            <div className="rounded-xl bg-[var(--bg-muted)] p-3 text-xs space-y-1">
              <p className="text-[var(--text-muted)]">E-mail atual associado à sua conta:</p>
              <p className="font-semibold text-[var(--text)]">{authInfo?.email ?? 'Não informado'}</p>
            </div>

            <form onSubmit={handleAlterarEmail} className="space-y-3.5" noValidate>
              <Input
                label="Novo e-mail"
                type="email"
                placeholder="novo@email.com"
                value={novoEmail}
                onChange={e => {
                  setNovoEmail(e.target.value)
                  if (erroEmail) setErroEmail('')
                }}
                required
                autoComplete="email"
              />

              <div className="rounded-xl bg-[var(--primary-soft)]/50 border border-[var(--primary)]/20 p-3 text-[11px] text-[var(--text-muted)] flex items-start gap-2">
                <ShieldCheck size={15} className="text-[var(--primary)] flex-shrink-0 mt-0.5" />
                <span>
                  A alteração exige confirmação por link enviado por e-mail e <strong>preserva integralmente</strong> seus lançamentos, contas, cartões, metas e configurações sem criar nova conta.
                </span>
              </div>

              {erroEmail && (
                <p className="text-xs text-[var(--danger)] bg-[var(--danger)]/10 px-3 py-2 rounded-lg" role="alert">
                  {erroEmail}
                </p>
              )}

              <div className="flex gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  className="flex-1"
                  onClick={() => setModalEmailOpen(false)}
                  disabled={salvandoEmail}
                >
                  Cancelar
                </Button>
                <Button type="submit" className="flex-1" loading={salvandoEmail}>
                  Enviar confirmação
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Alterar senha */}
      {modalSenhaOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setModalSenhaOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Alterar senha"
            onClick={e => e.stopPropagation()}
            className="bg-[var(--bg-elevated)] border border-[var(--border)] rounded-2xl p-5 max-w-md w-full space-y-4 shadow-xl animate-slide-up"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound size={18} className="text-[var(--primary)]" />
                <h3 className="text-base font-bold">Alterar senha</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalSenhaOpen(false)}
                aria-label="Fechar"
                className="w-8 h-8 rounded-xl bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--text)] flex items-center justify-center"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleAlterarSenha} className="space-y-3.5" noValidate>
              <div className="relative">
                <Input
                  label="Nova senha"
                  type={mostrarSenha ? 'text' : 'password'}
                  placeholder="Mínimo 8 caracteres com letras e números"
                  value={novaSenha}
                  onChange={e => {
                    setNovaSenha(e.target.value)
                    if (erroSenha) setErroSenha('')
                  }}
                  required
                  autoComplete="new-password"
                  className="pr-11"
                />
                <button
                  type="button"
                  onClick={() => setMostrarSenha(v => !v)}
                  aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-3 top-[34px] text-[var(--text-muted)] hover:text-[var(--text)] p-1"
                >
                  {mostrarSenha ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>

              <Input
                label="Confirmar nova senha"
                type={mostrarSenha ? 'text' : 'password'}
                placeholder="Repita a nova senha"
                value={confirmarSenha}
                onChange={e => {
                  setConfirmarSenha(e.target.value)
                  if (erroSenha) setErroSenha('')
                }}
                required
                autoComplete="new-password"
              />

              <label className="flex items-start gap-2.5 text-xs text-[var(--text-muted)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={encerrarOutrasSessoes}
                  onChange={e => setEncerrarOutrasSessoes(e.target.checked)}
                  className="mt-0.5 accent-[var(--primary)]"
                />
                <span>Encerrar sessões ativas em outros dispositivos após alterar a senha</span>
              </label>

              {erroSenha && (
                <p className="text-xs text-[var(--danger)] bg-[var(--danger)]/10 px-3 py-2 rounded-lg" role="alert">
                  {erroSenha}
                </p>
              )}

              <div className="flex gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  className="flex-1"
                  onClick={() => setModalSenhaOpen(false)}
                  disabled={salvandoSenha}
                >
                  Cancelar
                </Button>
                <Button type="submit" className="flex-1" loading={salvandoSenha}>
                  Salvar senha
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[var(--bg-elevated)] border border-[var(--border)] rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-xl animate-fade-in">
            <div className="w-12 h-12 rounded-full bg-[var(--danger)]/15 text-[var(--danger)] flex items-center justify-center mx-auto">
              <AlertTriangle size={24} />
            </div>
            <div className="text-center">
              <h3 className="text-lg font-bold">Apagar todos os lançamentos?</h3>
              <p className="text-xs text-[var(--text-muted)] mt-2 leading-relaxed">
                Esta ação é irreversível. Todas as suas receitas, despesas, parcelamentos e pagamentos de fatura serão removidos permanentemente.
              </p>
            </div>
            <div className="flex gap-2 pt-2">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => setConfirmModalOpen(false)}
                disabled={isPending}
              >
                Cancelar
              </Button>
              <Button
                variant="danger"
                className="flex-1"
                loading={isPending}
                onClick={handleConfirmarLimpeza}
              >
                Sim, apagar tudo
              </Button>
            </div>
          </div>
        </div>
      )}

      <p className="text-center text-[10px] text-[var(--text-subtle)] mt-8">FMIT - Gestor Financeiro v1.0.0</p>
    </Screen>
  )
}
