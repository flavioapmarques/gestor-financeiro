import { useEffect, useMemo } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  FileSearch,
  Info,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import type { ResultadoConciliacao } from '../../lib/conciliacaoOfx'
import { formatarDataBR } from '../../lib/buscaInteligente'
import { useBuscarSimilaresNoSistema } from '../../hooks/useData'
import { formatBRL } from '../../lib/utils'
import { Badge, Button } from '../../ui/primitives'
import { ResultadoLancamentoCard } from '../busca/ResultadoLancamentoCard'

interface InvestigarDuplicidadeModalProps {
  open: boolean
  conciliacao: ResultadoConciliacao | null
  onClose: () => void
  onAbrirBuscaInteligente: (consultaInicial: string) => void
}

export function InvestigarDuplicidadeModal({
  open,
  conciliacao,
  onClose,
  onAbrirBuscaInteligente,
}: InvestigarDuplicidadeModalProps) {
  useEffect(() => {
    if (!open) return
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleEsc)
    return () => window.removeEventListener('keydown', handleEsc)
  }, [open, onClose])

  const idsCandidatos = useMemo(
    () => (conciliacao?.candidatos ?? []).map(c => c.lancamento.id),
    [conciliacao],
  )

  const { data: outrosNoSistema = [], isLoading: carregandoOutros } = useBuscarSimilaresNoSistema(
    conciliacao?.transacao.valor ?? null,
    idsCandidatos,
    open && Boolean(conciliacao),
  )

  if (!open || !conciliacao) return null

  const { transacao, status, score, candidato, candidatos } = conciliacao
  const multiplosCandidatos = candidatos.length > 1

  const statusInfo = {
    ja_lancado: {
      titulo: 'Identificado como Já Lançado',
      variant: 'success' as const,
      descricao:
        candidato?.matchPorFitid
          ? 'Este registro foi identificado pelo identificador único (FITID) do arquivo OFX, indicando que esta movimentação já foi importada ou vinculada anteriormente.'
          : 'Este registro atingiu pontuação máxima de correspondência considerando valor, data, tipo e descrição na mesma conta/cartão.',
    },
    duplicidade: {
      titulo: 'Possível Duplicidade Detectada',
      variant: 'danger' as const,
      descricao:
        'Foram encontrados múltiplos lançamentos idênticos (mesma data, mesmo valor e descrição muito semelhante) nesta conta ou cartão.',
    },
    possivel: {
      titulo: 'Possível Correspondência',
      variant: 'warning' as const,
      descricao:
        candidato?.isParcelaCorrespondente
          ? 'Foi encontrada uma parcela prevista correspondente a esta compra parcelada.'
          : 'Foi encontrado um lançamento parecido nesta conta ou cartão, porém com pequena divergência de data ou descrição.',
    },
    nao_lancado: {
      titulo: 'Não Lançado',
      variant: 'default' as const,
      descricao: 'Nenhum lançamento correspondente foi encontrado automaticamente na conta ou cartão selecionado.',
    },
  }[status]

  const criteriosPrincipais = candidato?.criterios ?? []

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-0 sm:p-4"
      style={{ background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Investigar lançamento duplicado"
        onClick={e => e.stopPropagation()}
        className="bg-[var(--bg-elevated)] border border-[var(--border)] rounded-t-3xl sm:rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl animate-slide-up"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center flex-shrink-0">
              <FileSearch size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[var(--text)] truncate">
                Investigar correspondência OFX
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Consulta somente leitura — nenhum lançamento será alterado
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar investigação"
            className="w-8 h-8 rounded-xl bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--text)] flex items-center justify-center transition-colors flex-shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Corpo rolável */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* 1. Transação do OFX */}
          <div className="rounded-xl bg-[var(--bg-muted)] border border-[var(--border)] p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
                Movimentação no arquivo OFX
              </span>
              <Badge variant={statusInfo.variant}>
                {statusInfo.titulo} · {score} pts
              </Badge>
            </div>
            <div className="flex items-baseline justify-between gap-3 flex-wrap">
              <p className="text-sm font-bold text-[var(--text)]">{transacao.descricao}</p>
              <p
                className={`text-sm font-mono font-bold ${
                  transacao.tipo === 'receita' ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                }`}
              >
                {transacao.tipo === 'receita' ? '+' : '-'}
                {formatBRL(transacao.valor)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
              <span>Data OFX: <strong className="text-[var(--text)]">{formatarDataBR(transacao.data)}</strong></span>
              <span>Tipo: <strong className="text-[var(--text)] capitalize">{transacao.tipo}</strong></span>
              <span className="font-mono text-[10px]">FITID: {transacao.fitid}</span>
            </div>
          </div>

          {/* 2. Critérios que levaram à identificação */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 space-y-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck size={15} className="text-[var(--primary)] flex-shrink-0" />
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text)]">
                Critério de identificação
              </p>
            </div>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              {statusInfo.descricao}
            </p>
            {criteriosPrincipais.length > 0 && (
              <ul className="space-y-1.5 pt-1">
                {criteriosPrincipais.map((criterio, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-[var(--text)]">
                    <CheckCircle2 size={14} className="text-[var(--success)] mt-0.5 flex-shrink-0" />
                    <span>{criterio}</span>
                  </li>
                ))}
              </ul>
            )}

            {multiplosCandidatos && (
              <div className="mt-2 rounded-xl bg-amber-500/12 border border-amber-500/30 p-2.5 flex items-start gap-2 text-xs text-amber-400">
                <AlertTriangle size={15} className="flex-shrink-0 mt-0.5" />
                <span>
                  <strong>Atenção:</strong> existe mais de um possível lançamento correspondente ({candidatos.length} registros encontrados nesta conta/cartão). Confira cada um abaixo.
                </span>
              </div>
            )}
          </div>

          {/* 3. Lançamento(s) identificado(s) na conciliação */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                {candidatos.length > 1
                  ? `Lançamentos correspondentes encontrados (${candidatos.length})`
                  : 'Lançamento correspondente no sistema'}
              </p>
            </div>

            {candidatos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--text-muted)]">
                Nenhum lançamento correspondente foi vinculado na conta/cartão selecionado.
              </div>
            ) : (
              <div className="space-y-2.5">
                {candidatos.map((item, index) => (
                  <ResultadoLancamentoCard
                    key={item.lancamento.id}
                    lancamento={item.lancamento}
                    destaqueLabel={
                      index === 0
                        ? item.matchPorFitid
                          ? 'FITID exato'
                          : `Principal · ${item.score} pts`
                        : `Alternativa · ${item.score} pts`
                    }
                    motivos={item.criterios ?? []}
                    abrirEmNovaAba
                  />
                ))}
              </div>
            )}
          </div>

          {/* 4. Outros lançamentos com o mesmo valor em TODO o sistema (outras contas/cartões/datas) */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--border)]">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Outros registros de {formatBRL(transacao.valor)} no sistema
              </p>
              {!carregandoOutros && (
                <span className="text-[11px] text-[var(--text-muted)] font-mono">
                  {outrosNoSistema.length} encontrado{outrosNoSistema.length !== 1 ? 's' : ''}
                </span>
              )}
            </div>

            <div className="rounded-xl bg-[var(--bg-muted)]/60 border border-[var(--border)] px-3 py-2 flex items-start gap-2 text-[11px] text-[var(--text-muted)]">
              <Info size={14} className="text-[var(--primary)] flex-shrink-0 mt-0.5" />
              <span>
                Registros abaixo possuem o mesmo valor em outras contas, cartões ou datas diferentes. O sistema <strong>não</strong> os considera duplicados apenas pelo valor — exibimos apenas para facilitar sua conferência.
              </span>
            </div>

            {carregandoOutros ? (
              <p className="text-xs text-[var(--text-muted)] py-2">
                Verificando todas as contas e cartões...
              </p>
            ) : outrosNoSistema.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-1">
                Não há outros lançamentos com o valor exato de {formatBRL(transacao.valor)} em outras contas, cartões ou períodos.
              </p>
            ) : (
              <div className="space-y-2">
                {outrosNoSistema.slice(0, 8).map(l => (
                  <ResultadoLancamentoCard
                    key={l.id}
                    lancamento={l}
                    motivos={['Mesmo valor em outra conta, cartão ou data (não considerado duplicado automaticamente)']}
                    abrirEmNovaAba
                  />
                ))}
                {outrosNoSistema.length > 8 && (
                  <p className="text-[11px] text-[var(--text-muted)] text-center">
                    Mostrando 8 de {outrosNoSistema.length} registros. Use a Busca Inteligente para ver todos.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--border)] bg-[var(--bg-elevated)] flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const valorFormatado = transacao.valor.toFixed(2).replace('.', ',')
              onAbrirBuscaInteligente(`Existe algum lançamento de R$ ${valorFormatado}?`)
            }}
          >
            <Search size={14} />
            Pesquisar na Busca Inteligente
          </Button>
          <Button size="sm" onClick={onClose}>
            Fechar
          </Button>
        </div>
      </div>
    </div>
  )
}
