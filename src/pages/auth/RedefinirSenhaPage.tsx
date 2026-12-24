import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertTriangle, Check, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { signOut } from '../../lib/auth'
import { useStore } from '../../lib/store'
import {
  extrairErroUrlRecuperacao,
  traduzirErroAuth,
  validarSenha,
} from '../../lib/authValidation'
import { Button, Card, Input } from '../../ui/primitives'

type EstadoToken = 'verificando' | 'valido' | 'invalido'

export function RedefinirSenhaPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const setUserId = useStore(s => s.setUserId)

  const [estadoToken, setEstadoToken] = useState<EstadoToken>('verificando')
  const [erroToken, setErroToken] = useState('')
  const [emailConta, setEmailConta] = useState<string | null>(null)

  const [novaSenha, setNovaSenha] = useState('')
  const [confirmarSenha, setConfirmarSenha] = useState('')
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [erroForm, setErroForm] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    let ativo = true

    const erroUrl = extrairErroUrlRecuperacao(location.search, location.hash)
    if (erroUrl) {
      setErroToken(erroUrl)
      setEstadoToken('invalido')
      return
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!ativo) return
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session?.user)) {
        setEmailConta(session?.user?.email ?? null)
        setEstadoToken('valido')
      }
    })

    async function verificarSessaoRecuperacao() {
      try {
        // Suporte ao fluxo PKCE (?code=...)
        const params = new URLSearchParams(location.search)
        const code = params.get('code')
        if (code) {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code)
          if (!ativo) return
          if (error) {
            setErroToken(
              traduzirErroAuth(
                error,
                'Este link de recuperação expirou ou já foi utilizado. Solicite um novo link.',
              ),
            )
            setEstadoToken('invalido')
            return
          }
          if (data.session?.user) {
            setEmailConta(data.session.user.email ?? null)
            setEstadoToken('valido')
            // Limpa o parâmetro code da barra de endereço sem recarregar
            window.history.replaceState({}, document.title, '/auth/redefinir-senha')
            return
          }
        }

        // Verifica sessão estabelecida via hash (#access_token=...&type=recovery)
        const { data: { session } } = await supabase.auth.getSession()
        if (!ativo) return
        if (session?.user) {
          setEmailConta(session.user.email ?? null)
          setEstadoToken('valido')
          return
        }

        // Aguarda breve instante para o cliente Supabase processar o hash da URL
        await new Promise(resolve => setTimeout(resolve, 700))
        const { data: { session: sessaoTardia } } = await supabase.auth.getSession()
        if (!ativo) return
        if (sessaoTardia?.user) {
          setEmailConta(sessaoTardia.user.email ?? null)
          setEstadoToken('valido')
        } else {
          setErroToken(
            'Este link de recuperação é inválido, expirou ou já foi utilizado. Solicite um novo link para redefinir sua senha.',
          )
          setEstadoToken('invalido')
        }
      } catch (err: unknown) {
        if (!ativo) return
        setErroToken(
          traduzirErroAuth(
            err,
            'Não foi possível validar o link de recuperação. Solicite um novo link.',
          ),
        )
        setEstadoToken('invalido')
      }
    }

    void verificarSessaoRecuperacao()

    return () => {
      ativo = false
      subscription.unsubscribe()
    }
  }, [location.search, location.hash])

  const validacaoSenha = validarSenha(novaSenha, confirmarSenha)

  async function handleSalvarNovaSenha(e: React.FormEvent) {
    e.preventDefault()
    setErroForm('')

    const check = validarSenha(novaSenha, confirmarSenha)
    if (!check.valida) {
      setErroForm(check.erro ?? 'Verifique os requisitos da nova senha.')
      return
    }

    setSalvando(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: novaSenha })
      if (error) throw error

      // Invalida sessões antigas em todos os dispositivos e força login limpo com a nova senha
      try {
        await signOut('global')
      } catch {
        await signOut('local').catch(() => {})
      }
      setUserId(null)

      navigate('/auth?senha_redefinida=1', {
        replace: true,
        state: {
          msg: 'Senha redefinida com sucesso! Sessões anteriores foram encerradas. Faça login com sua nova senha.',
          email: emailConta ?? undefined,
        },
      })
    } catch (err: unknown) {
      setErroForm(traduzirErroAuth(err, 'Não foi possível salvar a nova senha. Tente novamente.'))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] flex flex-col px-6 py-10 max-w-lg mx-auto">
      <div className="mb-8">
        <div className="w-14 h-14 rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center mb-4">
          <KeyRound size={26} />
        </div>
        <h1 className="text-2xl font-bold text-[var(--text)]">Redefinir senha</h1>
        <p className="text-[var(--text-muted)] text-sm mt-1">
          Cadastre uma nova senha segura para acessar sua conta do FMIT.
        </p>
      </div>

      {estadoToken === 'verificando' && (
        <Card className="py-10 flex flex-col items-center gap-3 text-center">
          <div className="w-8 h-8 rounded-full border-2 border-[var(--primary)] border-t-transparent animate-spin" />
          <p className="text-sm font-medium text-[var(--text)]">Validando link de recuperação...</p>
          <p className="text-xs text-[var(--text-muted)]">Verificando autenticidade e prazo de validade do token.</p>
        </Card>
      )}

      {estadoToken === 'invalido' && (
        <Card className="space-y-4 border-[var(--danger)]/30">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--danger)]/15 text-[var(--danger)] flex items-center justify-center flex-shrink-0">
              <AlertTriangle size={20} />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[var(--text)]">Link expirado ou inválido</h2>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                {erroToken}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-2">
            <Link to="/auth/recuperar" className="w-full">
              <Button type="button" className="w-full" size="lg">
                Solicitar novo link de recuperação
              </Button>
            </Link>
            <Link to="/auth" className="w-full">
              <Button type="button" variant="ghost" className="w-full">
                Voltar para o login
              </Button>
            </Link>
          </div>
        </Card>
      )}

      {estadoToken === 'valido' && (
        <form onSubmit={handleSalvarNovaSenha} className="space-y-4">
          {emailConta && (
            <div className="rounded-xl bg-[var(--bg-muted)] border border-[var(--border)] px-3.5 py-2.5 text-xs text-[var(--text-muted)] flex items-center justify-between gap-2">
              <span>Conta verificada:</span>
              <strong className="text-[var(--text)] truncate">{emailConta}</strong>
            </div>
          )}

          <div className="relative">
            <Input
              label="Nova senha"
              type={mostrarSenha ? 'text' : 'password'}
              placeholder="Mínimo 8 caracteres com letras e números"
              value={novaSenha}
              onChange={e => {
                setNovaSenha(e.target.value)
                if (erroForm) setErroForm('')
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
              if (erroForm) setErroForm('')
            }}
            required
            autoComplete="new-password"
          />

          {/* Indicadores de requisitos da senha */}
          <div className="rounded-xl bg-[var(--bg-muted)]/70 border border-[var(--border)] p-3 space-y-1.5 text-xs">
            <p className="font-semibold text-[var(--text)] text-[11px] uppercase tracking-wider">
              Requisitos da nova senha
            </p>
            <RequisitoItem ok={validacaoSenha.criterios.minimoCaracteres} texto="Pelo menos 8 caracteres" />
            <RequisitoItem ok={validacaoSenha.criterios.temLetra} texto="Pelo menos uma letra" />
            <RequisitoItem ok={validacaoSenha.criterios.temNumero} texto="Pelo menos um número" />
            <RequisitoItem
              ok={confirmarSenha.length > 0 && novaSenha === confirmarSenha}
              texto="Confirmação idêntica à nova senha"
            />
          </div>

          {erroForm && (
            <p
              className="text-xs text-[var(--danger)] bg-[var(--danger)]/10 border border-[var(--danger)]/20 px-3 py-2.5 rounded-xl"
              role="alert"
            >
              {erroForm}
            </p>
          )}

          <Button type="submit" className="w-full" size="lg" loading={salvando}>
            Salvar nova senha
          </Button>

          <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 justify-center pt-1">
            <ShieldCheck size={13} className="text-[var(--primary)]" />
            Ao salvar, sessões antigas serão encerradas por segurança.
          </p>
        </form>
      )}
    </div>
  )
}

function RequisitoItem({ ok, texto }: { ok: boolean; texto: string }) {
  return (
    <div className={`flex items-center gap-2 ${ok ? 'text-[var(--success)]' : 'text-[var(--text-muted)]'}`}>
      <span
        className={`w-4 h-4 rounded-full flex items-center justify-center border ${
          ok
            ? 'bg-[var(--success)]/15 border-[var(--success)] text-[var(--success)]'
            : 'border-[var(--border)]'
        }`}
      >
        {ok && <Check size={10} strokeWidth={3} />}
      </span>
      <span>{texto}</span>
    </div>
  )
}
