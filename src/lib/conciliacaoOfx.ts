import type { Lancamento } from './supabase'
import type { TransacaoOfx } from './ofx'
import { extrairDadosParcelamentoDescricao } from './parcelamentoOfx'

export type StatusConciliacao = 'ja_lancado' | 'possivel' | 'nao_lancado' | 'duplicidade'

export interface ConfigConciliacaoOfx {
  pesoValor: number
  pesoDataExata: number
  pesoDataTolerada: number
  pesoDescricao: number
  toleranciaDias: number
}

export const CONFIG_CONCILIACAO_OFX: ConfigConciliacaoOfx = {
  pesoValor: 50,
  pesoDataExata: 30,
  pesoDataTolerada: 20,
  pesoDescricao: 20,
  toleranciaDias: 3,
}

export interface CandidatoConciliacao {
  lancamento: Lancamento
  score: number
  diferencaDias: number
  isParcelaCorrespondente?: boolean
  matchPorFitid?: boolean
  similaridadeDescricao?: number
  matchPorDataVencimento?: boolean
  criterios?: string[]
}

export interface ResultadoConciliacao {
  transacao: TransacaoOfx
  status: StatusConciliacao
  score: number
  candidato: CandidatoConciliacao | null
  candidatos: CandidatoConciliacao[]
}

const PALAVRAS_BANCARIAS = new Set([
  'compra',
  'debito',
  'credito',
  'transf',
  'transferencia',
  'pix',
  'ted',
  'doc',
  'pagto',
  'pagamento',
  'recarga',
  'tarifa',
  'iof',
  'saque',
  'autoatendimento',
  'banco',
  'cartao',
  'parc',
  'parcela',
])

export function normalizarDescricaoOfx(descricao: string): string {
  return descricao
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function tokensDescricao(descricao: string): Set<string> {
  return new Set(
    normalizarDescricaoOfx(descricao)
      .split(/\s+/)
      .filter(token => token.length >= 3 && !PALAVRAS_BANCARIAS.has(token)),
  )
}

function similaridadeDescricao(a: string, b: string): number {
  const normalizadaA = normalizarDescricaoOfx(a)
  const normalizadaB = normalizarDescricaoOfx(b)
  if (!normalizadaA || !normalizadaB) return 0
  if (normalizadaA === normalizadaB || normalizadaA.includes(normalizadaB) || normalizadaB.includes(normalizadaA)) return 1

  const tokensA = tokensDescricao(a)
  const tokensB = tokensDescricao(b)
  if (tokensA.size === 0 || tokensB.size === 0) return 0
  const compartilhados = [...tokensA].filter(token => tokensB.has(token)).length
  return compartilhados / new Set([...tokensA, ...tokensB]).size
}

function diferencaDias(dataA: string, dataB: string): number {
  const a = Date.parse(`${dataA}T12:00:00Z`)
  const b = Date.parse(`${dataB}T12:00:00Z`)
  return Math.round(Math.abs(a - b) / (24 * 60 * 60 * 1000))
}

function temFitid(transacao: TransacaoOfx, lancamento: Lancamento): boolean {
  return lancamento.tags?.some(tag => tag === `ofx:${transacao.fitid}`) ?? false
}

function fingerprint(transacao: TransacaoOfx): string {
  return `${transacao.data}|${transacao.tipo}|${Math.round(transacao.valor * 100)}|${normalizarDescricaoOfx(transacao.descricao)}`
}

function scoreCandidato(
  transacao: TransacaoOfx,
  lancamento: Lancamento,
  config: ConfigConciliacaoOfx,
): CandidatoConciliacao | null {
  if (transacao.tipo !== lancamento.tipo) return null
  if (Math.round(transacao.valor * 100) !== Math.round(lancamento.valor * 100)) return null

  const criterios: string[] = [
    `Mesmo tipo (${transacao.tipo === 'receita' ? 'Receita' : 'Despesa'})`,
    'Valor exato idêntico',
  ]

  // 1. Verifica se corresponde a uma parcela futura previamente gerada
  const infoTx = extrairDadosParcelamentoDescricao(transacao.descricao)
  const simParcela = similaridadeDescricao(infoTx.descricaoBase, lancamento.descricao)
  const isParcelaCorrespondente =
    lancamento.parcelado &&
    infoTx.parcelado &&
    lancamento.parcela_atual === infoTx.parcelaAtual &&
    lancamento.total_parcelas === infoTx.totalParcelas &&
    simParcela >= 0.35

  if (isParcelaCorrespondente) {
    const diasVenc = lancamento.data_vencimento_parcela
      ? diferencaDias(transacao.data, lancamento.data_vencimento_parcela)
      : diferencaDias(transacao.data, lancamento.data)
    criterios.push(`Parcela correspondente (${lancamento.parcela_atual}/${lancamento.total_parcelas})`)
    criterios.push(`Descrição compatível (${Math.round(simParcela * 100)}%)`)
    if (lancamento.data_vencimento_parcela) {
      criterios.push(
        diasVenc === 0
          ? 'Data da fatura exata'
          : `Data da fatura com ${diasVenc} dia${diasVenc > 1 ? 's' : ''} de diferença`,
      )
    }
    return {
      lancamento,
      score: 100,
      diferencaDias: diasVenc,
      isParcelaCorrespondente: true,
      matchPorFitid: false,
      similaridadeDescricao: simParcela,
      matchPorDataVencimento: Boolean(lancamento.data_vencimento_parcela),
      criterios,
    }
  }

  // 2. Cálculo regular de diferença de datas
  // Para cartões, a data do extrato pode refletir a data da compra ou a data de vencimento da fatura
  const diasCompra = diferencaDias(transacao.data, lancamento.data)
  const diasVenc = lancamento.data_vencimento_parcela
    ? diferencaDias(transacao.data, lancamento.data_vencimento_parcela)
    : Infinity
  const matchPorDataVencimento = diasVenc < diasCompra
  const dias = Math.min(diasCompra, diasVenc)

  if (dias > config.toleranciaDias) return null

  let score = config.pesoValor
  score += dias === 0 ? config.pesoDataExata : config.pesoDataTolerada
  if (dias === 0) {
    criterios.push(matchPorDataVencimento ? 'Data de cobrança na fatura idêntica' : 'Data exata idêntica')
  } else {
    criterios.push(
      `${matchPorDataVencimento ? 'Data de cobrança' : 'Data'} próxima (${dias} dia${dias > 1 ? 's' : ''} de diferença, tolerância de ${config.toleranciaDias} dias)`,
    )
  }

  const simDesc = similaridadeDescricao(transacao.descricao, lancamento.descricao)
  if (simDesc >= 0.35) {
    score += config.pesoDescricao
    criterios.push(`Descrição semelhante (${Math.round(simDesc * 100)}%)`)
  } else {
    criterios.push('Descrição divergente (não pontuou na descrição)')
  }

  return {
    lancamento,
    score,
    diferencaDias: dias,
    matchPorFitid: false,
    similaridadeDescricao: simDesc,
    matchPorDataVencimento,
    criterios,
  }
}

export function conciliarTransacaoOfx(
  transacao: TransacaoOfx,
  lancamentos: Lancamento[],
  config: ConfigConciliacaoOfx = CONFIG_CONCILIACAO_OFX,
): ResultadoConciliacao {
  const porFitid = lancamentos.find(lancamento => temFitid(transacao, lancamento))
  if (porFitid) {
    const diasCompra = diferencaDias(transacao.data, porFitid.data)
    const diasVenc = porFitid.data_vencimento_parcela
      ? diferencaDias(transacao.data, porFitid.data_vencimento_parcela)
      : Infinity
    const diasFitid = Math.min(diasCompra, diasVenc)
    const simFitid = similaridadeDescricao(transacao.descricao, porFitid.descricao)
    const criteriosFitid = [
      `Identificador único OFX (FITID: ${transacao.fitid}) já registrado neste lançamento`,
    ]
    if (Math.round(transacao.valor * 100) === Math.round(porFitid.valor * 100)) {
      criteriosFitid.push('Valor exato idêntico')
    }
    if (diasFitid === 0) {
      criteriosFitid.push('Data exata idêntica')
    } else if (Number.isFinite(diasFitid)) {
      criteriosFitid.push(`Data com ${diasFitid} dia${diasFitid > 1 ? 's' : ''} de diferença`)
    }

    const candidatoPrincipal: CandidatoConciliacao = {
      lancamento: porFitid,
      score: config.pesoValor + config.pesoDataExata + config.pesoDescricao,
      diferencaDias: Number.isFinite(diasFitid) ? diasFitid : 0,
      matchPorFitid: true,
      similaridadeDescricao: simFitid,
      matchPorDataVencimento: diasVenc < diasCompra,
      criterios: criteriosFitid,
    }

    // Também lista outros possíveis candidatos na mesma conta/cartão para transparência na investigação
    const outrosCandidatos = lancamentos
      .filter(l => l.id !== porFitid.id)
      .map(l => scoreCandidato(transacao, l, config))
      .filter((c): c is CandidatoConciliacao => c !== null)
      .sort((a, b) => b.score - a.score)

    return {
      transacao,
      status: 'ja_lancado',
      score: 100,
      candidato: candidatoPrincipal,
      candidatos: [candidatoPrincipal, ...outrosCandidatos],
    }
  }

  const candidatos = lancamentos
    .map(lancamento => scoreCandidato(transacao, lancamento, config))
    .filter((candidato): candidato is CandidatoConciliacao => candidato !== null)
    .sort((a, b) => b.score - a.score)

  const melhor = candidatos[0] ?? null
  const mesmaChave = melhor != null && candidatos.filter(candidato => (
    candidato.score === melhor.score
    && candidato.lancamento.data === melhor.lancamento.data
    && Math.round(candidato.lancamento.valor * 100) === Math.round(melhor.lancamento.valor * 100)
    && similaridadeDescricao(candidato.lancamento.descricao, melhor.lancamento.descricao) >= 0.8
  )).length > 1

  if (mesmaChave) {
    return { transacao, status: 'duplicidade', score: melhor.score, candidato: melhor, candidatos }
  }

  // Se a melhor correspondência é uma parcela pré-gerada que ainda NÃO foi efetivada:
  // ela é uma correspondência para atualização/confirmação (status 'possivel' com score 100 e flag)
  if (melhor && melhor.isParcelaCorrespondente && !melhor.lancamento.efetivado) {
    return { transacao, status: 'possivel', score: 100, candidato: melhor, candidatos }
  }

  if (melhor && melhor.score >= 100) return { transacao, status: 'ja_lancado', score: melhor.score, candidato: melhor, candidatos }
  if (melhor && melhor.score >= 70) return { transacao, status: 'possivel', score: melhor.score, candidato: melhor, candidatos }
  return { transacao, status: 'nao_lancado', score: melhor?.score ?? 0, candidato: melhor, candidatos }
}

export function conciliarExtratoOfx(
  transacoes: TransacaoOfx[],
  lancamentos: Lancamento[],
  config: ConfigConciliacaoOfx = CONFIG_CONCILIACAO_OFX,
): ResultadoConciliacao[] {
  return transacoes.map(transacao => conciliarTransacaoOfx(transacao, lancamentos, config))
}

/**
 * Retorna se o status da conciliação indica que o lançamento já foi importado ou é duplicidade.
 */
export function isStatusImportadoOuDuplicado(status: StatusConciliacao): boolean {
  return status === 'ja_lancado' || status === 'duplicidade'
}

/**
 * Filtra as conciliações para visualização respeitando a opção de ocultar importados.
 */
export function filtrarConciliacoesVisiveis(
  conciliacoes: ResultadoConciliacao[],
  ocultarJaImportados: boolean
): ResultadoConciliacao[] {
  if (!ocultarJaImportados) return conciliacoes
  return conciliacoes.filter(item => !isStatusImportadoOuDuplicado(item.status))
}

/**
 * Calcula o resumo de quantidades das conciliações OFX.
 */
export function calcularResumoConciliacao(conciliacoes: ResultadoConciliacao[]) {
  let jaLancados = 0
  let duplicidades = 0
  let possiveis = 0
  let naoLancados = 0

  for (const c of conciliacoes) {
    if (c.status === 'ja_lancado') jaLancados++
    else if (c.status === 'duplicidade') duplicidades++
    else if (c.status === 'possivel') possiveis++
    else if (c.status === 'nao_lancado') naoLancados++
  }

  return {
    total: conciliacoes.length,
    jaLancados,
    duplicidades,
    possiveis,
    naoLancados,
    totalImportadosOuDuplicados: jaLancados + duplicidades,
  }
}
