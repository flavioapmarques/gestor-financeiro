import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  FileSearch,
  Search,
  Sparkles,
  X,
  ArrowRight,
  Info,
} from 'lucide-react'
import {
  useBancos,
  useBuscaInteligenteLancamentos,
  useCartoes,
  useCategorias,
} from '../../hooks/useData'
import {
  formatarDataBR,
  interpretarConsultaBusca,
  obterLocalizacaoLancamento,
  type LocalizacaoLancamento,
} from '../../lib/buscaInteligente'
import { isStatusImportadoOuDuplicado, type ResultadoConciliacao } from '../../lib/conciliacaoOfx'
import { formatBRL } from '../../lib/utils'
import { Badge, Button } from '../../ui/primitives'
import { ResultadoLancamentoCard } from './ResultadoLancamentoCard'

const SUGESTOES_BASE = [
  'Existe algum lançamento de R$ 347,90?',
  'Procure uma compra de aproximadamente R$ 350',
  'Existe alguma movimentação no dia 15/11?',
  'Procure um lançamento com descrição supermercado',
  'Onde está o lançamento identificado como duplicado?',
]

interface BuscaInteligentePanelProps {
  consultaInicial?: string
  conciliacoesOfx?: ResultadoConciliacao[]
  abrirEmNovaAba?: boolean
  onAbrirRegistro?: (rota: string, localizacao: LocalizacaoLancamento) => void
  onInvestigarConciliacao?: (item: ResultadoConciliacao) => void
}

export function BuscaInteligentePanel({
  consultaInicial = '',
  conciliacoesOfx = [],
  abrirEmNovaAba = true,
  onAbrirRegistro,
  onInvestigarConciliacao,
}: BuscaInteligentePanelProps) {
  const [textoInput, setTextoInput] = useState(consultaInicial)
  const [consultaAtiva, setConsultaAtiva] = useState(consultaInicial)

  useEffect(() => {
    setTextoInput(consultaInicial)
    setConsultaAtiva(consultaInicial)
  }, [consultaInicial])

  const { data: bancos = [] } = useBancos()
  const { data: cartoes = [] } = useCartoes()
  const { data: categorias = [] } = useCategorias()

  const filtros = useMemo(() => {
    if (!consultaAtiva.trim()) return null
    return interpretarConsultaBusca(consultaAtiva, { bancos, cartoes, categorias })
  }, [consultaAtiva, bancos, cartoes, categorias])

  // Para intenção pura de duplicados no contexto OFX, só consulta o banco se houver critérios adicionais ou se não houver OFX carregado
  const temCriterioExtraAlemDeDuplicados = Boolean(
    filtros &&
      (filtros.valorMin !== undefined ||
        filtros.valorMax !== undefined ||
        filtros.dataExata ||
        filtros.diaMes ||
        filtros.mesAno ||
        filtros.apenasMes !== undefined ||
        filtros.apenasDia !== undefined ||
        filtros.tipo ||
        filtros.efetivado !== undefined ||
        filtros.parcelado ||
        filtros.bancoId ||
        filtros.cartaoId ||
        filtros.categoriaId ||
        filtros.termosDescricao.length > 0),
  )

  const deveConsultarBanco = Boolean(
    filtros &&
      filtros.temCriterio &&
      (filtros.intencao !== 'investigar_duplicados' || temCriterioExtraAlemDeDuplicados),
  )

  const { data: resultados = [], isFetching, isError } = useBuscaInteligenteLancamentos(
    filtros,
    deveConsultarBanco,
  )

  // Duplicados e correspondências do arquivo OFX atualmente aberto (quando houver)
  const duplicadosOfx = useMemo(() => {
    const marcados = conciliacoesOfx.filter(
      c => isStatusImportadoOuDuplicado(c.status) || c.status === 'possivel',
    )
    if (!filtros || !temCriterioExtraAlemDeDuplicados) return marcados

    return marcados.filter(item => {
      if (filtros.valorMin !== undefined && item.transacao.valor < filtros.valorMin - 0.01) return false
      if (filtros.valorMax !== undefined && item.transacao.valor > filtros.valorMax + 0.01) return false
      if (filtros.dataExata && item.transacao.data !== filtros.dataExata) return false
      if (filtros.diaMes) {
        const [, mesStr, diaStr] = item.transacao.data.split('-')
        if (parseInt(diaStr, 10) !== filtros.diaMes.dia || parseInt(mesStr, 10) !== filtros.diaMes.mes) {
          return false
        }
      }
      if (filtros.termosDescricao.length > 0) {
        const desc = `${item.transacao.descricao} ${item.candidato?.lancamento.descricao ?? ''}`.toLowerCase()
        if (!filtros.termosDescricao.some(t => desc.includes(t))) return false
      }
      return true
    })
  }, [conciliacoesOfx, filtros, temCriterioExtraAlemDeDuplicados])

  const sugestoes = useMemo(() => {
    const lista = [...SUGESTOES_BASE]
    // Se há duplicados no OFX atual, destaca primeiro a sugestão de duplicados e o valor real do primeiro item
    const primeiroDuplicado = conciliacoesOfx.find(c => isStatusImportadoOuDuplicado(c.status))
    if (primeiroDuplicado) {
      const valorBr = primeiroDuplicado.transacao.valor.toFixed(2).replace('.', ',')
      return [
        'Onde está o lançamento identificado como duplicado?',
        `Existe algum lançamento de R$ ${valorBr}?`,
        ...lista.slice(1, 4),
      ]
    }
    return lista
  }, [conciliacoesOfx])

  function executarBusca(texto?: string) {
    const q = (texto ?? textoInput).trim()
    setTextoInput(q)
    setConsultaAtiva(q)
  }

  function tentarAproximado() {
    if (!filtros?.valorExato) return
    const valorFormatado = filtros.valorExato.toFixed(2).replace('.', ',')
    executarBusca(`Procure um lançamento de aproximadamente R$ ${valorFormatado}`)
  }

  return (
    <div className="space-y-4">
      {/* Campo de pesquisa em linguagem natural */}
      <form
        onSubmit={e => {
          e.preventDefault()
          executarBusca()
        }}
        className="space-y-2.5"
      >
        <div className="relative flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              size={17}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--primary)] pointer-events-none"
            />
            <input
              type="text"
              value={textoInput}
              onChange={e => setTextoInput(e.target.value)}
              placeholder="Pergunte algo ou digite um valor, data ou descrição..."
              aria-label="Busca inteligente de lançamentos"
              className="w-full bg-[var(--bg-muted)] border border-[var(--border)] rounded-xl pl-10 pr-9 py-3 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary-soft)] transition-all"
            />
            {textoInput && (
              <button
                type="button"
                onClick={() => {
                  setTextoInput('')
                  setConsultaAtiva('')
                }}
                aria-label="Limpar pesquisa"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg-elevated)] transition-colors"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <Button type="submit" size="md" disabled={!textoInput.trim()}>
            Buscar
          </Button>
        </div>

        {/* Sugestões rápidas clicáveis */}
        {!consultaAtiva && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-[var(--text-muted)]">
              Exemplos de perguntas que você pode fazer:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {sugestoes.map(sug => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => executarBusca(sug)}
                  className="text-left text-[11px] px-2.5 py-1.5 rounded-xl bg-[var(--bg-muted)] hover:bg-[var(--primary-soft)] text-[var(--text-muted)] hover:text-[var(--primary)] border border-[var(--border)] hover:border-[var(--primary)]/30 transition-colors"
                >
                  {sug}
                </button>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Interpretação dos filtros identificados */}
      {filtros && filtros.resumoFiltros.length > 0 && (
        <div className="rounded-xl bg-[var(--bg-muted)]/70 border border-[var(--border)] px-3 py-2 flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary)]">
            <Sparkles size={12} />
            Entendido:
          </span>
          {filtros.resumoFiltros.map((item, idx) => (
            <span
              key={idx}
              className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text)] font-medium"
            >
              {item}
            </span>
          ))}
        </div>
      )}

      {/* Seção especial: Investigação de duplicados do arquivo OFX atual */}
      {filtros?.intencao === 'investigar_duplicados' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
              <FileSearch size={14} className="text-[var(--primary)]" />
              Duplicidades e correspondências no extrato OFX atual
            </p>
            {conciliacoesOfx.length > 0 && (
              <span className="text-[11px] font-mono text-[var(--text-muted)]">
                {duplicadosOfx.length} registro{duplicadosOfx.length !== 1 ? 's' : ''}
              </span>
            )}
          </div>

          {conciliacoesOfx.length === 0 ? (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-muted)]/50 p-3.5 flex items-start gap-2.5 text-xs text-[var(--text-muted)]">
              <Info size={16} className="text-[var(--primary)] flex-shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-[var(--text)]">Nenhum arquivo OFX carregado no momento</p>
                <p>
                  Carregue um arquivo OFX na tela de importação para investigar duplicidades dele, ou digite um valor, data ou descrição acima (ex.: <em>"Existe algum lançamento de R$ 347,90?"</em>) para pesquisar em todos os seus lançamentos cadastrados.
                </p>
              </div>
            </div>
          ) : duplicadosOfx.length === 0 ? (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-muted)]/50 p-3.5 text-xs text-[var(--text-muted)]">
              Nenhuma movimentação marcada como já lançada, duplicidade ou possível correspondência corresponde a essa pesquisa no extrato OFX atual.
            </div>
          ) : (
            <div className="space-y-2.5">
              {duplicadosOfx.map(item => {
                const loc = item.candidato ? obterLocalizacaoLancamento(item.candidato.lancamento) : null
                return (
                  <div
                    key={item.transacao.fitid}
                    className="rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge
                            variant={
                              item.status === 'ja_lancado'
                                ? 'success'
                                : item.status === 'duplicidade'
                                  ? 'danger'
                                  : 'warning'
                            }
                          >
                            {item.status === 'ja_lancado'
                              ? 'Já lançado'
                              : item.status === 'duplicidade'
                                ? 'Possível duplicidade'
                                : 'Possível correspondência'}
                          </Badge>
                          {item.candidatos.length > 1 && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-400">
                              <AlertTriangle size={11} />
                              {item.candidatos.length} correspondências
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-bold text-[var(--text)] mt-1 truncate">
                          {item.transacao.descricao}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          OFX: {formatarDataBR(item.transacao.data)} · FITID {item.transacao.fitid}
                        </p>
                      </div>
                      <p
                        className={`text-sm font-mono font-bold whitespace-nowrap ${
                          item.transacao.tipo === 'receita' ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                        }`}
                      >
                        {item.transacao.tipo === 'receita' ? '+' : '-'}
                        {formatBRL(item.transacao.valor)}
                      </p>
                    </div>

                    {item.candidato && loc && (
                      <div className="rounded-lg bg-[var(--bg-muted)] p-2.5 text-[11px] space-y-1">
                        <p className="text-[var(--text)]">
                          <strong>No sistema:</strong> {item.candidato.lancamento.descricao} ({formatarDataBR(item.candidato.lancamento.data)})
                        </p>
                        <p className="text-[var(--text-muted)]">
                          <strong>Onde está:</strong> {loc.caminhoTexto}
                        </p>
                        {item.candidato.criterios && item.candidato.criterios.length > 0 && (
                          <p className="text-[var(--text-muted)]">
                            <strong>Critério:</strong> {item.candidato.criterios.join(' · ')}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      {onInvestigarConciliacao && (
                        <button
                          type="button"
                          onClick={() => onInvestigarConciliacao(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] hover:bg-[var(--primary)] hover:text-white text-[11px] font-semibold transition-colors"
                        >
                          <FileSearch size={12} />
                          Investigar detalhes
                        </button>
                      )}
                      {loc && abrirEmNovaAba && (
                        <a
                          href={loc.rota}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-muted)] hover:bg-[var(--border)] text-[var(--text)] text-[11px] font-semibold transition-colors"
                        >
                          Abrir registro
                          <ArrowRight size={11} />
                        </a>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Resultados da consulta no banco de dados */}
      {deveConsultarBanco && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Lançamentos encontrados no sistema
            </p>
            {!isFetching && (
              <span className="text-[11px] font-mono text-[var(--text-muted)]">
                {resultados.length} resultado{resultados.length !== 1 ? 's' : ''}
              </span>
            )}
          </div>

          {isFetching && (
            <div className="space-y-2">
              {[1, 2, 3].map(i => (
                <div
                  key={i}
                  className="h-24 rounded-xl bg-[var(--bg-muted)] border border-[var(--border)] animate-pulse-soft"
                />
              ))}
            </div>
          )}

          {isError && (
            <p className="text-xs text-[var(--danger)] p-3 rounded-xl bg-[var(--danger)]/10 border border-[var(--danger)]/20">
              Não foi possível consultar os lançamentos agora. Tente novamente em instantes.
            </p>
          )}

          {!isFetching && !isError && resultados.length === 0 && (
            <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center space-y-3">
              <p className="text-sm font-semibold text-[var(--text)]">
                Nenhum lançamento encontrado para esta consulta
              </p>
              <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                Pesquisamos em todas as suas contas bancárias, cartões e períodos anteriores e atuais.
              </p>
              {filtros?.valorExato && !filtros.valorAproximado && (
                <div className="pt-1">
                  <Button variant="outline" size="sm" onClick={tentarAproximado}>
                    <Sparkles size={13} />
                    Tentar valor aproximado (~{formatBRL(filtros.valorExato)})
                  </Button>
                </div>
              )}
            </div>
          )}

          {!isFetching && !isError && resultados.length > 0 && (
            <div className="space-y-2.5">
              {resultados.map(item => (
                <ResultadoLancamentoCard
                  key={item.lancamento.id}
                  lancamento={item.lancamento}
                  motivos={item.motivos}
                  localizacao={item.localizacao}
                  abrirEmNovaAba={abrirEmNovaAba}
                  onAbrirRegistro={onAbrirRegistro}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {consultaAtiva && filtros && !filtros.temCriterio && (
        <div className="rounded-xl border border-dashed border-[var(--border)] p-5 text-center text-xs text-[var(--text-muted)]">
          Não identifiquei um critério de busca nessa frase. Tente informar um <strong>valor</strong> (ex.: R$ 347,90), uma <strong>data</strong> (ex.: 15/11) ou parte da <strong>descrição</strong> (ex.: supermercado).
        </div>
      )}
    </div>
  )
}

interface BuscaInteligenteModalProps {
  open: boolean
  onClose: () => void
  consultaInicial?: string
  conciliacoesOfx?: ResultadoConciliacao[]
  onInvestigarConciliacao?: (item: ResultadoConciliacao) => void
}

export function BuscaInteligenteModal({
  open,
  onClose,
  consultaInicial = '',
  conciliacoesOfx = [],
  onInvestigarConciliacao,
}: BuscaInteligenteModalProps) {
  useEffect(() => {
    if (!open) return
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleEsc)
    return () => window.removeEventListener('keydown', handleEsc)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-0 sm:p-4"
      style={{ background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Busca Inteligente de Lançamentos"
        onClick={e => e.stopPropagation()}
        className="bg-[var(--bg-elevated)] border border-[var(--border)] rounded-t-3xl sm:rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl animate-slide-up"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white flex-shrink-0 shadow-sm"
              style={{ background: 'linear-gradient(135deg, var(--primary) 0%, #7928CA 100%)' }}
            >
              <Sparkles size={17} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[var(--text)] truncate">
                Busca Inteligente
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Localize lançamentos em todas as contas, cartões e períodos (somente consulta)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Busca Inteligente"
            className="w-8 h-8 rounded-xl bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--text)] flex items-center justify-center transition-colors flex-shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Conteúdo rolável */}
        <div className="p-5 overflow-y-auto flex-1">
          <BuscaInteligentePanel
            consultaInicial={consultaInicial}
            conciliacoesOfx={conciliacoesOfx}
            abrirEmNovaAba
            onInvestigarConciliacao={onInvestigarConciliacao}
          />
        </div>
      </div>
    </div>
  )
}
