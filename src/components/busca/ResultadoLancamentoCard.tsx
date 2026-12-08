import {
  Calendar,
  CreditCard,
  ExternalLink,
  Landmark,
  MapPin,
  Tag,
  CheckCircle2,
  Clock,
  Layers,
} from 'lucide-react'
import type { Lancamento } from '../../lib/supabase'
import { formatarDataBR, obterLocalizacaoLancamento, type LocalizacaoLancamento } from '../../lib/buscaInteligente'
import { formatBRL } from '../../lib/utils'
import { Badge } from '../../ui/primitives'
import { TxIcon } from '../../ui/finance'

interface ResultadoLancamentoCardProps {
  lancamento: Lancamento
  motivos?: string[]
  localizacao?: LocalizacaoLancamento
  destaqueLabel?: string
  abrirEmNovaAba?: boolean
  onAbrirRegistro?: (rota: string, localizacao: LocalizacaoLancamento) => void
}

export function ResultadoLancamentoCard({
  lancamento,
  motivos = [],
  localizacao: localizacaoProp,
  destaqueLabel,
  abrirEmNovaAba = true,
  onAbrirRegistro,
}: ResultadoLancamentoCardProps) {
  const localizacao = localizacaoProp ?? obterLocalizacaoLancamento(lancamento)
  const fitidTag = lancamento.tags?.find(t => t.startsWith('ofx:'))
  const temDataFaturaDiferente =
    Boolean(lancamento.data_vencimento_parcela) &&
    lancamento.data_vencimento_parcela !== lancamento.data

  const valorCor =
    lancamento.tipo === 'receita'
      ? 'text-[var(--success)]'
      : lancamento.tipo === 'transferencia'
        ? 'text-[var(--accent)]'
        : 'text-[var(--danger)]'

  const sinal = lancamento.tipo === 'receita' ? '+' : lancamento.tipo === 'transferencia' ? '' : '-'

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-3.5 space-y-2.5 transition-colors hover:border-[var(--primary)]/40">
      {/* Cabeçalho: ícone + descrição + valor */}
      <div className="flex items-start gap-3">
        <TxIcon
          tipo={lancamento.tipo}
          cor={lancamento.categoria?.cor}
          viaCartao={Boolean(lancamento.cartao_id)}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-sm font-bold text-[var(--text)] truncate">
                  {lancamento.descricao}
                </p>
                {destaqueLabel && (
                  <Badge variant="default">{destaqueLabel}</Badge>
                )}
              </div>
              {lancamento.observacao && (
                <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                  {lancamento.observacao}
                </p>
              )}
            </div>
            <p className={`text-sm font-mono font-bold tabular-nums whitespace-nowrap flex-shrink-0 ${valorCor}`}>
              {sinal}{formatBRL(lancamento.valor)}
            </p>
          </div>
        </div>
      </div>

      {/* Metadados estruturados: Data, Conta/Cartão, Categoria, Status */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--bg-muted)] text-[var(--text)] font-medium">
          <Calendar size={11} className="text-[var(--text-muted)]" />
          {formatarDataBR(lancamento.data)}
        </span>

        {temDataFaturaDiferente && lancamento.data_vencimento_parcela && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] font-medium">
            <CreditCard size={11} />
            Fatura: {formatarDataBR(lancamento.data_vencimento_parcela)}
          </span>
        )}

        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--bg-muted)] text-[var(--text)] font-medium">
          {localizacao.isCartao ? (
            <CreditCard size={11} className="text-[#9D4EDD]" />
          ) : (
            <Landmark size={11} className="text-[var(--accent)]" />
          )}
          {localizacao.origemNome}
        </span>

        {lancamento.categoria?.nome && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--bg-muted)] text-[var(--text-muted)] font-medium">
            <span
              className="w-2 h-2 rounded-full flex-shrink-0"
              style={{ background: lancamento.categoria.cor || 'var(--primary)' }}
            />
            {lancamento.categoria.nome}
          </span>
        )}

        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-semibold ${
            lancamento.efetivado
              ? 'bg-[var(--success)]/12 text-[var(--success)]'
              : 'bg-[var(--warning)]/15 text-[var(--warning)]'
          }`}
        >
          {lancamento.efetivado ? <CheckCircle2 size={11} /> : <Clock size={11} />}
          {lancamento.efetivado ? 'Efetivado' : 'Pendente'}
        </span>

        {lancamento.parcelado && lancamento.parcela_atual && lancamento.total_parcelas && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--bg-muted)] text-[var(--text-muted)] font-semibold">
            <Layers size={11} />
            Parcela {lancamento.parcela_atual}/{lancamento.total_parcelas}
          </span>
        )}

        {fitidTag && (
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-500/12 text-blue-400 font-mono text-[10px]"
            title={`Identificador OFX vinculado: ${fitidTag.slice(4)}`}
          >
            <Tag size={10} />
            OFX vinculado
          </span>
        )}
      </div>

      {/* Critérios / Motivos */}
      {motivos.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {motivos.map((m, idx) => (
            <span
              key={idx}
              className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] font-medium"
            >
              {m}
            </span>
          ))}
        </div>
      )}

      {/* Rodapé: localização exata + ação de abrir registro original (somente leitura) */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)] flex-wrap">
        <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] min-w-0">
          <MapPin size={12} className="text-[var(--primary)] flex-shrink-0" />
          <span className="truncate">{localizacao.caminhoTexto}</span>
        </span>

        {abrirEmNovaAba ? (
          <a
            href={localizacao.rota}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] hover:bg-[var(--primary)] hover:text-white text-[11px] font-semibold transition-colors flex-shrink-0"
          >
            Abrir registro
            <ExternalLink size={11} />
          </a>
        ) : (
          <button
            type="button"
            onClick={() => onAbrirRegistro?.(localizacao.rota, localizacao)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] hover:bg-[var(--primary)] hover:text-white text-[11px] font-semibold transition-colors flex-shrink-0"
          >
            Abrir registro
            <ExternalLink size={11} />
          </button>
        )}
      </div>
    </div>
  )
}
