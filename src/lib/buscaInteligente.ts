import type { Banco, Cartao, Categoria, Lancamento } from './supabase'
import { converterPalavrasParaNumero, normalizarTexto } from './vozLancamento'
import { formatBRL, nomeMes, primeiroDiaMes, ultimoDiaMes, subtrairMeses } from './utils'

export type IntencaoBusca = 'busca_geral' | 'investigar_duplicados'

export interface FiltrosBuscaInteligente {
  consultaOriginal: string
  intencao: IntencaoBusca
  valorExato?: number
  valorMin?: number
  valorMax?: number
  valorAproximado: boolean
  toleranciaValor?: number
  dataExata?: string // YYYY-MM-DD
  diaMes?: { dia: number; mes: number }
  mesAno?: { mes: number; ano: number }
  apenasMes?: number
  apenasDia?: number
  dataInicio?: string
  dataFim?: string
  tipo?: 'receita' | 'despesa' | 'transferencia'
  efetivado?: boolean
  parcelado?: boolean
  somenteCartao?: boolean
  somenteBanco?: boolean
  bancoId?: string
  bancoNome?: string
  cartaoId?: string
  cartaoNome?: string
  categoriaId?: string
  categoriaNome?: string
  termosDescricao: string[]
  resumoFiltros: string[]
  temCriterio: boolean
}

export interface LocalizacaoLancamento {
  isCartao: boolean
  origemNome: string
  caminhoTexto: string
  rota: string
  mes: number
  ano: number
}

export interface ResultadoBuscaInteligente {
  lancamento: Lancamento
  relevancia: number
  motivos: string[]
  localizacao: LocalizacaoLancamento
}

export interface ContextoBuscaInteligente {
  bancos?: Banco[]
  cartoes?: Cartao[]
  categorias?: Categoria[]
  dataReferencia?: Date
}

const MESES_MAP: Record<string, number> = {
  janeiro: 1, jan: 1,
  fevereiro: 2, fev: 2,
  marco: 3, mar: 3,
  abril: 4, abr: 4,
  maio: 5, mai: 5,
  junho: 6, jun: 6,
  julho: 7, jul: 7,
  agosto: 8, ago: 8,
  setembro: 9, set: 9,
  outubro: 10, out: 10,
  novembro: 11, nov: 11,
  dezembro: 12, dez: 12,
}

const STOPWORDS_BUSCA = new Set([
  'a', 'ao', 'aos', 'as', 'o', 'os', 'um', 'uma', 'uns', 'umas',
  'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
  'por', 'para', 'pra', 'pro', 'com', 'sem', 'sobre', 'entre', 'ate',
  'que', 'qual', 'quais', 'onde', 'quando', 'como', 'porque',
  'existe', 'existem', 'ha', 'tem', 'tenho', 'algum', 'alguma', 'alguns', 'algumas',
  'procure', 'procurar', 'busque', 'buscar', 'pesquise', 'pesquisar',
  'encontre', 'encontrar', 'localize', 'localizar', 'mostre', 'mostrar',
  'ver', 'veja', 'quero', 'preciso', 'saber', 'me', 'diga', 'liste', 'listar',
  'esta', 'estao', 'foi', 'foram', 'era', 'sao', 'ser',
  'lancamento', 'lancamentos', 'movimentacao', 'movimentacoes', 'transacao', 'transacoes',
  'registro', 'registros', 'item', 'itens', 'valor', 'valores', 'preco',
  'descricao', 'descricoes', 'nome', 'estabelecimento', 'local', 'chamado', 'chamada',
  'reais', 'real', 'rs', 'r', 'dia', 'data', 'mes', 'ano',
  'aproximadamente', 'aproximado', 'aproximada', 'aprox', 'cerca', 'torno', 'volta', 'perto', 'mais', 'menos',
  'acima', 'maior', 'abaixo', 'menor', 'partir', 'exato', 'exata', 'exatamente',
  'identificado', 'identificada', 'considerado', 'considerada', 'marcado', 'marcada',
  'duplicado', 'duplicada', 'duplicados', 'duplicadas', 'duplicidade', 'duplicidades',
  'importado', 'importada', 'importados', 'importadas', 'lancado', 'lancada', 'ja',
  'ofx', 'extrato', 'sistema', 'conta', 'contas', 'banco', 'bancos', 'cartao', 'cartoes', 'fatura',
  'despesa', 'despesas', 'compra', 'compras', 'gasto', 'gastos',
  'receita', 'receitas', 'entrada', 'entradas',
  'transferencia', 'transferencias',
  'pendente', 'pendentes', 'aberto', 'previsto', 'prevista',
  'efetivado', 'efetivada', 'pago', 'paga', 'confirmado', 'confirmada', 'liquidado',
  'parcelado', 'parcelada', 'parcela', 'parcelas',
  'categoria', 'credito', 'debito', 'bancaria', 'corrente', 'poupanca',
  'hoje', 'ontem', 'este', 'esse', 'atual', 'passado', 'ultimo', 'anterior',
])

function formatDateIso(ano: number, mes: number, dia: number): string {
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

function isDataValida(ano: number, mes: number, dia: number): boolean {
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31 || ano < 1990 || ano > 2100) return false
  const d = new Date(Date.UTC(ano, mes - 1, dia))
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia
}

function parseNumeroBR(raw: string): number | null {
  const limpo = raw.trim().replace(/^r\$\s*/i, '')
  if (!limpo) return null

  // Ex: 1.250,90 ou 1.250
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(limpo)) {
    const val = parseFloat(limpo.replace(/\./g, '').replace(',', '.'))
    return Number.isFinite(val) ? val : null
  }
  // Ex: 347,90 ou 347.90
  if (/^\d+[.,]\d{1,2}$/.test(limpo)) {
    const val = parseFloat(limpo.replace(',', '.'))
    return Number.isFinite(val) ? val : null
  }
  // Ex: 350
  if (/^\d+$/.test(limpo)) {
    const val = parseFloat(limpo)
    return Number.isFinite(val) ? val : null
  }
  return null
}

function calcularToleranciaAproximada(valor: number): number {
  return Math.max(15, Math.round(valor * 0.1 * 100) / 100)
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Interpreta uma pergunta ou termo em linguagem natural (português) em filtros estruturados
 * para busca eficiente no banco de dados e ordenação por relevância.
 */
export function interpretarConsultaBusca(
  consulta: string,
  contexto: ContextoBuscaInteligente = {},
): FiltrosBuscaInteligente {
  const hoje = contexto.dataReferencia ?? new Date()
  const normOriginal = normalizarTexto(consulta)
  let restante = normOriginal

  const filtros: FiltrosBuscaInteligente = {
    consultaOriginal: consulta.trim(),
    intencao: 'busca_geral',
    valorAproximado: false,
    termosDescricao: [],
    resumoFiltros: [],
    temCriterio: false,
  }

  if (!normOriginal) return filtros

  // 1. Intenção de investigar duplicados / já importados
  if (
    /\b(duplicad[oa]s?|duplicidades?|ja\s+importad[oa]s?|ja\s+lancad[oa]s?|identificad[oa]\s+como\s+duplicad[oa])\b/.test(
      normOriginal,
    )
  ) {
    filtros.intencao = 'investigar_duplicados'
    filtros.resumoFiltros.push('Investigação de duplicidades')
  }

  // 2. Extração de DATAS (antes dos valores numéricos para não confundir 15/11 com valor)
  const removerTrecho = (matchStr: string) => {
    restante = restante.replace(matchStr, ' ')
  }

  // 2a. ISO YYYY-MM-DD
  const mIso = restante.match(/\b(\d{4})-(\d{2})-(\d{2})\b/)
  if (mIso) {
    const ano = parseInt(mIso[1], 10)
    const mes = parseInt(mIso[2], 10)
    const dia = parseInt(mIso[3], 10)
    if (isDataValida(ano, mes, dia)) {
      filtros.dataExata = formatDateIso(ano, mes, dia)
      filtros.dataInicio = filtros.dataExata
      filtros.dataFim = filtros.dataExata
      filtros.resumoFiltros.push(`Data: ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${ano}`)
      removerTrecho(mIso[0])
    }
  }

  // 2b. DD/MM/YYYY ou DD-MM-YYYY
  if (!filtros.dataExata) {
    const mDmy = restante.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/)
    if (mDmy) {
      const dia = parseInt(mDmy[1], 10)
      const mes = parseInt(mDmy[2], 10)
      let ano = parseInt(mDmy[3], 10)
      if (ano < 100) ano += 2000
      if (isDataValida(ano, mes, dia)) {
        filtros.dataExata = formatDateIso(ano, mes, dia)
        filtros.dataInicio = filtros.dataExata
        filtros.dataFim = filtros.dataExata
        filtros.resumoFiltros.push(`Data: ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${ano}`)
        removerTrecho(mDmy[0])
      }
    }
  }

  // 2c. MM/YYYY
  if (!filtros.dataExata && !filtros.mesAno) {
    const mMy = restante.match(/\b(0?[1-9]|1[0-2])\/(20\d{2})\b/)
    if (mMy) {
      const mes = parseInt(mMy[1], 10)
      const ano = parseInt(mMy[2], 10)
      filtros.mesAno = { mes, ano }
      filtros.dataInicio = primeiroDiaMes(mes, ano)
      filtros.dataFim = ultimoDiaMes(mes, ano)
      filtros.resumoFiltros.push(`Período: ${nomeMes(mes, ano)}`)
      removerTrecho(mMy[0])
    }
  }

  // 2d. DD/MM (sem ano — pesquisa em períodos anteriores e atuais)
  if (!filtros.dataExata && !filtros.mesAno) {
    const mDm = restante.match(/\b(?:dia\s+)?(\d{1,2})\/(\d{1,2})\b/)
    if (mDm) {
      const dia = parseInt(mDm[1], 10)
      const mes = parseInt(mDm[2], 10)
      if (mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31) {
        filtros.diaMes = { dia, mes }
        filtros.resumoFiltros.push(`Dia ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')} (todos os anos)`)
        removerTrecho(mDm[0])
      }
    }
  }

  // 2e. "15 de novembro (de 2026)"
  const nomesMesRegex = Object.keys(MESES_MAP).join('|')
  if (!filtros.dataExata && !filtros.diaMes && !filtros.mesAno) {
    const mDiaMesExtenso = restante.match(
      new RegExp(`\\b(?:dia\\s+)?(\\d{1,2})\\s+de\\s+(${nomesMesRegex})(?:\\s+(?:de\\s+)?(20\\d{2}))?\\b`),
    )
    if (mDiaMesExtenso) {
      const dia = parseInt(mDiaMesExtenso[1], 10)
      const mes = MESES_MAP[mDiaMesExtenso[2]]
      const ano = mDiaMesExtenso[3] ? parseInt(mDiaMesExtenso[3], 10) : null
      if (ano && isDataValida(ano, mes, dia)) {
        filtros.dataExata = formatDateIso(ano, mes, dia)
        filtros.dataInicio = filtros.dataExata
        filtros.dataFim = filtros.dataExata
        filtros.resumoFiltros.push(`Data: ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${ano}`)
        removerTrecho(mDiaMesExtenso[0])
      } else if (mes && dia >= 1 && dia <= 31) {
        filtros.diaMes = { dia, mes }
        filtros.resumoFiltros.push(`Dia ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')} (todos os anos)`)
        removerTrecho(mDiaMesExtenso[0])
      }
    }
  }

  // 2f. "<mês> de YYYY" ou "em <mês>"
  if (!filtros.dataExata && !filtros.diaMes && !filtros.mesAno) {
    const mMesAnoExt = restante.match(
      new RegExp(`\\b(?:em\\s+|de\\s+|mes\\s+de\\s+)?(${nomesMesRegex})(?:\\s+(?:de\\s+)?(20\\d{2}))\\b`),
    )
    if (mMesAnoExt) {
      const mes = MESES_MAP[mMesAnoExt[1]]
      const ano = parseInt(mMesAnoExt[2], 10)
      filtros.mesAno = { mes, ano }
      filtros.dataInicio = primeiroDiaMes(mes, ano)
      filtros.dataFim = ultimoDiaMes(mes, ano)
      filtros.resumoFiltros.push(`Período: ${nomeMes(mes, ano)}`)
      removerTrecho(mMesAnoExt[0])
    } else {
      const mSoMes = restante.match(
        new RegExp(`\\b(?:em|no\\s+mes\\s+de|mes\\s+de|fatura\\s+de|de)\\s+(${nomesMesRegex})\\b`),
      )
      if (mSoMes) {
        const mes = MESES_MAP[mSoMes[1]]
        filtros.apenasMes = mes
        filtros.resumoFiltros.push(`Mês: ${mSoMes[1]}`)
        removerTrecho(mSoMes[0])
      }
    }
  }

  // 2g. Datas relativas e "dia 15"
  if (!filtros.dataExata && !filtros.diaMes && !filtros.mesAno && !filtros.apenasMes) {
    if (/\bhoje\b/.test(restante)) {
      const iso = formatDateIso(hoje.getFullYear(), hoje.getMonth() + 1, hoje.getDate())
      filtros.dataExata = iso
      filtros.dataInicio = iso
      filtros.dataFim = iso
      filtros.resumoFiltros.push('Data: Hoje')
      restante = restante.replace(/\bhoje\b/, ' ')
    } else if (/\bontem\b/.test(restante)) {
      const ontem = new Date(hoje)
      ontem.setDate(ontem.getDate() - 1)
      const iso = formatDateIso(ontem.getFullYear(), ontem.getMonth() + 1, ontem.getDate())
      filtros.dataExata = iso
      filtros.dataInicio = iso
      filtros.dataFim = iso
      filtros.resumoFiltros.push('Data: Ontem')
      restante = restante.replace(/\bontem\b/, ' ')
    } else if (/\b(mes\s+passado|ultimo\s+mes|mes\s+anterior)\b/.test(restante)) {
      const { mes, ano } = subtrairMeses(hoje.getFullYear(), hoje.getMonth() + 1, 1)
      filtros.mesAno = { mes, ano }
      filtros.dataInicio = primeiroDiaMes(mes, ano)
      filtros.dataFim = ultimoDiaMes(mes, ano)
      filtros.resumoFiltros.push(`Período: ${nomeMes(mes, ano)}`)
      restante = restante.replace(/\b(mes\s+passado|ultimo\s+mes|mes\s+anterior)\b/, ' ')
    } else if (/\b(este\s+mes|esse\s+mes|mes\s+atual)\b/.test(restante)) {
      const mes = hoje.getMonth() + 1
      const ano = hoje.getFullYear()
      filtros.mesAno = { mes, ano }
      filtros.dataInicio = primeiroDiaMes(mes, ano)
      filtros.dataFim = ultimoDiaMes(mes, ano)
      filtros.resumoFiltros.push(`Período: ${nomeMes(mes, ano)}`)
      restante = restante.replace(/\b(este\s+mes|esse\s+mes|mes\s+atual)\b/, ' ')
    } else {
      const mSoDia = restante.match(/\bdia\s+(\d{1,2})\b/)
      if (mSoDia) {
        const dia = parseInt(mSoDia[1], 10)
        if (dia >= 1 && dia <= 31) {
          filtros.apenasDia = dia
          filtros.resumoFiltros.push(`Dia ${dia}`)
          removerTrecho(mSoDia[0])
        }
      }
    }
  }

  // 3. Extração de VALORES MONETÁRIOS
  const numPattern = `(?:r\\$\\s*)?(\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+[.,]\\d{1,2}|\\d+)`

  // 3a. Faixa: "entre 100 e 200" ou "de 100 a 200"
  const mFaixa = restante.match(
    new RegExp(`\\b(?:entre|de)\\s+${numPattern}(?:\\s*reais?)?\\s+(?:e|a|ate)\\s+${numPattern}(?:\\s*reais?)?\\b`),
  )
  if (mFaixa) {
    const v1 = parseNumeroBR(mFaixa[1])
    const v2 = parseNumeroBR(mFaixa[2])
    if (v1 !== null && v2 !== null) {
      filtros.valorMin = Math.min(v1, v2)
      filtros.valorMax = Math.max(v1, v2)
      filtros.valorAproximado = true
      filtros.resumoFiltros.push(`Valor: ${formatBRL(filtros.valorMin)} a ${formatBRL(filtros.valorMax)}`)
      removerTrecho(mFaixa[0])
    }
  }

  // 3b. Acima / maior que
  if (filtros.valorMin === undefined && filtros.valorMax === undefined) {
    const mAcima = restante.match(
      new RegExp(`\\b(?:acima\\s+de|maior\\s+que|mais\\s+de|a\\s+partir\\s+de)\\s+${numPattern}(?:\\s*reais?)?\\b`),
    )
    if (mAcima) {
      const v = parseNumeroBR(mAcima[1])
      if (v !== null) {
        filtros.valorMin = v
        filtros.valorAproximado = true
        filtros.resumoFiltros.push(`Valor ≥ ${formatBRL(v)}`)
        removerTrecho(mAcima[0])
      }
    }
  }

  // 3c. Abaixo / menor que / até
  if (filtros.valorMin === undefined && filtros.valorMax === undefined) {
    const mAbaixo = restante.match(
      new RegExp(`\\b(?:abaixo\\s+de|menor\\s+que|menos\\s+de|ate)\\s+${numPattern}(?:\\s*reais?)?\\b`),
    )
    if (mAbaixo) {
      const v = parseNumeroBR(mAbaixo[1])
      if (v !== null) {
        filtros.valorMin = 0
        filtros.valorMax = v
        filtros.valorAproximado = true
        filtros.resumoFiltros.push(`Valor ≤ ${formatBRL(v)}`)
        removerTrecho(mAbaixo[0])
      }
    }
  }

  // 3d. Aproximado: "aproximadamente R$ 350", "cerca de 350", "~350", "por volta de 350"
  const temIndicadorAproximado =
    /\b(aproximadamente|aproximado|aproximada|aprox|cerca\s+de|em\s+torno\s+de|por\s+volta\s+de|perto\s+de|mais\s+ou\s+menos|uns|umas)\b/.test(
      restante,
    ) || /~\s*(?:r\$\s*)?\d/.test(restante)

  if (filtros.valorMin === undefined && filtros.valorMax === undefined) {
    // Primeiro tenta com R$ ou decimais ou seguido de reais
    const mValorExplicito =
      restante.match(new RegExp(`(?:~\\s*)?r\\$\\s*(\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+[.,]\\d{1,2}|\\d+)`)) ||
      restante.match(new RegExp(`(?:~\\s*)?(\\d{1,3}(?:\\.\\d{3})+,\\d{1,2}|\\d+[.,]\\d{1,2})(?:\\s*reais?)?`)) ||
      restante.match(new RegExp(`(?:~\\s*)?(\\d+(?:\\.\\d{3})*)\\s*(?:reais|real)\\b`)) ||
      restante.match(
        new RegExp(
          `(?:aproximadamente|aproximado|aprox\\.?|cerca\\s+de|em\\s+torno\\s+de|por\\s+volta\\s+de|perto\\s+de|mais\\s+ou\\s+menos|valor\\s+(?:de\\s+)?|de\\s+|~)\\s*(?:r\\$\\s*)?(\\d{1,3}(?:\\.\\d{3})*(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)\\b`,
        ),
      ) ||
      // Se o usuário digitou apenas um número (ex: "350" ou "347,90")
      restante.match(/^\s*(\d+(?:[.,]\d{1,2})?)\s*$/)

    if (mValorExplicito) {
      const v = parseNumeroBR(mValorExplicito[1])
      if (v !== null && v > 0) {
        if (temIndicadorAproximado) {
          const tol = calcularToleranciaAproximada(v)
          filtros.valorExato = v
          filtros.valorAproximado = true
          filtros.toleranciaValor = tol
          filtros.valorMin = Math.max(0, Math.round((v - tol) * 100) / 100)
          filtros.valorMax = Math.round((v + tol) * 100) / 100
          filtros.resumoFiltros.push(`Valor aprox.: ${formatBRL(v)} (±${formatBRL(tol)})`)
        } else {
          filtros.valorExato = v
          filtros.valorAproximado = false
          filtros.valorMin = Math.max(0, Math.round((v - 0.01) * 100) / 100)
          filtros.valorMax = Math.round((v + 0.01) * 100) / 100
          filtros.resumoFiltros.push(`Valor: ${formatBRL(v)}`)
        }
        removerTrecho(mValorExplicito[0])
      }
    } else {
      // Fallback: valor por extenso antes de "reais" (ex: "trezentos e cinquenta reais")
      const mExtenso = restante.match(/\b([a-z\s]+?)\s+(?:reais|real)\b/)
      if (mExtenso) {
        const palavras = mExtenso[1].trim().split(/\s+/).slice(-6).join(' ')
        const v = converterPalavrasParaNumero(palavras)
        if (v !== null && v > 0) {
          if (temIndicadorAproximado) {
            const tol = calcularToleranciaAproximada(v)
            filtros.valorExato = v
            filtros.valorAproximado = true
            filtros.toleranciaValor = tol
            filtros.valorMin = Math.max(0, Math.round((v - tol) * 100) / 100)
            filtros.valorMax = Math.round((v + tol) * 100) / 100
            filtros.resumoFiltros.push(`Valor aprox.: ${formatBRL(v)} (±${formatBRL(tol)})`)
          } else {
            filtros.valorExato = v
            filtros.valorMin = Math.max(0, Math.round((v - 0.01) * 100) / 100)
            filtros.valorMax = Math.round((v + 0.01) * 100) / 100
            filtros.resumoFiltros.push(`Valor: ${formatBRL(v)}`)
          }
          removerTrecho(mExtenso[0])
        }
      }
    }
  }

  // 4. Tipo de lançamento (só restringe se explicitamente citado)
  if (/\b(transferencias?|transf)\b/.test(normOriginal)) {
    filtros.tipo = 'transferencia'
    filtros.resumoFiltros.push('Tipo: Transferência')
  } else if (/\b(receitas?|entradas?|rendimentos?)\b/.test(normOriginal)) {
    filtros.tipo = 'receita'
    filtros.resumoFiltros.push('Tipo: Receita')
  } else if (/\b(despesas?|compras?|gastos?)\b/.test(normOriginal)) {
    filtros.tipo = 'despesa'
    filtros.resumoFiltros.push('Tipo: Despesa')
  }

  // 5. Status (efetivado / pendente) e parcelado
  if (/\b(pendentes?|em\s+aberto|nao\s+efetivad[oa]s?|nao\s+pag[oa]s?|previst[oa]s?|a\s+pagar)\b/.test(normOriginal)) {
    filtros.efetivado = false
    filtros.resumoFiltros.push('Status: Pendente')
  } else if (/\b(efetivad[oa]s?|pag[oa]s?|confirmad[oa]s?|liquidad[oa]s?)\b/.test(normOriginal)) {
    filtros.efetivado = true
    filtros.resumoFiltros.push('Status: Efetivado')
  }

  if (/\b(parcelad[oa]s?|parcelas?)\b/.test(normOriginal)) {
    filtros.parcelado = true
    filtros.resumoFiltros.push('Somente parcelados')
  }

  // 6. Contas bancárias, cartões e categorias cadastradas do usuário
  if (contexto.cartoes?.length) {
    const ordenados = [...contexto.cartoes].sort((a, b) => b.nome.length - a.nome.length)
    for (const c of ordenados) {
      const nomeNorm = normalizarTexto(c.nome)
      if (nomeNorm.length >= 3 && new RegExp(`\\b${escapeRegExp(nomeNorm)}\\b`).test(restante)) {
        filtros.cartaoId = c.id
        filtros.cartaoNome = c.nome
        filtros.resumoFiltros.push(`Cartão: ${c.nome}`)
        restante = restante.replace(new RegExp(`\\b${escapeRegExp(nomeNorm)}\\b`, 'g'), ' ')
        break
      }
    }
  }

  if (contexto.bancos?.length && !filtros.cartaoId) {
    const ordenados = [...contexto.bancos].sort(
      (a, b) => Math.max(b.instituicao.length, b.nome.length) - Math.max(a.instituicao.length, a.nome.length),
    )
    for (const b of ordenados) {
      const candidatos = [b.instituicao, b.nome]
        .map(normalizarTexto)
        .filter(n => n.length >= 3)
        .sort((x, y) => y.length - x.length)
      const matched = candidatos.find(n => new RegExp(`\\b${escapeRegExp(n)}\\b`).test(restante))
      if (matched) {
        filtros.bancoId = b.id
        filtros.bancoNome = b.instituicao || b.nome
        filtros.resumoFiltros.push(`Conta: ${filtros.bancoNome}`)
        restante = restante.replace(new RegExp(`\\b${escapeRegExp(matched)}\\b`, 'g'), ' ')
        break
      }
    }
  }

  if (!filtros.cartaoId && !filtros.bancoId) {
    const isPagamentoDeFatura = /\bpagament[oa]s?\s+(?:da\s+|de\s+)?fatura\b/.test(normOriginal)
    if (!isPagamentoDeFatura && /\b(no\s+cartao|do\s+cartao|cartao\s+de\s+credito|cartoes|no\s+credito|na\s+fatura|fatura)\b/.test(normOriginal)) {
      filtros.somenteCartao = true
      filtros.resumoFiltros.push('Apenas cartões')
    } else if (/\b(conta\s+bancaria|conta\s+corrente|no\s+debito|debito)\b/.test(normOriginal)) {
      filtros.somenteBanco = true
      filtros.resumoFiltros.push('Apenas contas bancárias')
    }
  }

  if (contexto.categorias?.length) {
    const ordenadas = [...contexto.categorias].sort((a, b) => b.nome.length - a.nome.length)
    for (const cat of ordenadas) {
      const catNorm = normalizarTexto(cat.nome)
      // Só vincula categoria se o usuário citou "categoria X" ou se o nome exato apareceu e não queremos perder busca na descrição
      if (
        catNorm.length >= 3 &&
        new RegExp(`\\bcategoria\\s+(?:de\\s+)?${escapeRegExp(catNorm)}\\b`).test(restante)
      ) {
        filtros.categoriaId = cat.id
        filtros.categoriaNome = cat.nome
        filtros.resumoFiltros.push(`Categoria: ${cat.nome}`)
        restante = restante.replace(
          new RegExp(`\\bcategoria\\s+(?:de\\s+)?${escapeRegExp(catNorm)}\\b`, 'g'),
          ' ',
        )
        break
      }
    }
  }

  // 7. Termos livres de descrição (o que sobrou após remover stop words e filtros já extraídos)
  const tokensLimpos = restante
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map(t => t.trim())
    .filter(t => t.length >= 2 && !STOPWORDS_BUSCA.has(t) && !/^\d+$/.test(t))

  filtros.termosDescricao = Array.from(new Set(tokensLimpos))
  if (filtros.termosDescricao.length > 0) {
    filtros.resumoFiltros.push(`Descrição: "${filtros.termosDescricao.join(' ')}"`)
  }

  filtros.temCriterio = Boolean(
    filtros.intencao === 'investigar_duplicados' ||
      filtros.valorMin !== undefined ||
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
      filtros.somenteCartao ||
      filtros.somenteBanco ||
      filtros.termosDescricao.length > 0,
  )

  return filtros
}

/**
 * Calcula onde o lançamento está localizado no sistema (tela, conta/cartão, mês/ano)
 * e gera a rota com destaque direto para o registro original.
 */
export function obterLocalizacaoLancamento(lancamento: Lancamento): LocalizacaoLancamento {
  const isCartao = Boolean(lancamento.cartao_id)
  const dataRef = isCartao ? (lancamento.data_vencimento_parcela || lancamento.data) : lancamento.data
  const [anoStr, mesStr] = dataRef.split('-')
  const ano = parseInt(anoStr, 10) || new Date().getFullYear()
  const mes = parseInt(mesStr, 10) || new Date().getMonth() + 1

  if (isCartao && lancamento.cartao_id) {
    const cartaoNome = lancamento.cartao?.nome || 'Cartão de crédito'
    return {
      isCartao: true,
      origemNome: cartaoNome,
      caminhoTexto: `Cartões › ${cartaoNome} › Fatura ${nomeMes(mes, ano)}`,
      rota: `/cartoes/${lancamento.cartao_id}?mes=${mes}&ano=${ano}&destaque=${encodeURIComponent(lancamento.id)}`,
      mes,
      ano,
    }
  }

  const bancoNome = lancamento.banco?.instituicao || lancamento.banco?.nome || 'Conta bancária'
  const bancoParam = lancamento.banco_id ? `&banco=${encodeURIComponent(lancamento.banco_id)}` : ''
  return {
    isCartao: false,
    origemNome: bancoNome,
    caminhoTexto: `Lançamentos › ${bancoNome} › ${nomeMes(mes, ano)}`,
    rota: `/lancamentos?mes=${mes}&ano=${ano}${bancoParam}&destaque=${encodeURIComponent(lancamento.id)}`,
    mes,
    ano,
  }
}

function extrairPartesData(dataIso?: string): { ano: number; mes: number; dia: number } | null {
  if (!dataIso) return null
  const partes = dataIso.split('-')
  if (partes.length !== 3) return null
  return {
    ano: parseInt(partes[0], 10),
    mes: parseInt(partes[1], 10),
    dia: parseInt(partes[2], 10),
  }
}

function correspondeData(lancamento: Lancamento, filtros: FiltrosBuscaInteligente): { ok: boolean; motivo?: string; pontos: number } {
  const datasParaTestar: { valor: string; label: string }[] = [{ valor: lancamento.data, label: 'Data' }]
  if (lancamento.data_vencimento_parcela && lancamento.data_vencimento_parcela !== lancamento.data) {
    datasParaTestar.push({ valor: lancamento.data_vencimento_parcela, label: 'Fatura' })
  }

  if (filtros.dataExata) {
    for (const d of datasParaTestar) {
      if (d.valor === filtros.dataExata) {
        return { ok: true, motivo: `${d.label} exata (${formatarDataBR(d.valor)})`, pontos: 35 }
      }
    }
    return { ok: false, pontos: 0 }
  }

  if (filtros.diaMes) {
    for (const d of datasParaTestar) {
      const p = extrairPartesData(d.valor)
      if (p && p.dia === filtros.diaMes.dia && p.mes === filtros.diaMes.mes) {
        return { ok: true, motivo: `${d.label}: ${formatarDataBR(d.valor)}`, pontos: 32 }
      }
    }
    return { ok: false, pontos: 0 }
  }

  if (filtros.mesAno) {
    for (const d of datasParaTestar) {
      const p = extrairPartesData(d.valor)
      if (p && p.mes === filtros.mesAno.mes && p.ano === filtros.mesAno.ano) {
        return { ok: true, motivo: `${d.label} em ${nomeMes(p.mes, p.ano)}`, pontos: 25 }
      }
    }
    return { ok: false, pontos: 0 }
  }

  if (filtros.apenasMes !== undefined) {
    for (const d of datasParaTestar) {
      const p = extrairPartesData(d.valor)
      if (p && p.mes === filtros.apenasMes) {
        return { ok: true, motivo: `${d.label}: ${formatarDataBR(d.valor)}`, pontos: 20 }
      }
    }
    return { ok: false, pontos: 0 }
  }

  if (filtros.apenasDia !== undefined) {
    for (const d of datasParaTestar) {
      const p = extrairPartesData(d.valor)
      if (p && p.dia === filtros.apenasDia) {
        return { ok: true, motivo: `${d.label}: ${formatarDataBR(d.valor)}`, pontos: 20 }
      }
    }
    return { ok: false, pontos: 0 }
  }

  return { ok: true, pontos: 0 }
}

export function formatarDataBR(dataIso: string): string {
  const p = extrairPartesData(dataIso)
  if (!p) return dataIso
  return `${String(p.dia).padStart(2, '0')}/${String(p.mes).padStart(2, '0')}/${p.ano}`
}

/**
 * Filtra e ordena os lançamentos candidatos retornados pelo banco,
 * gerando explicações claras de por que cada registro apareceu no resultado.
 */
export function filtrarEOrdenarResultadosBusca(
  lancamentos: Lancamento[],
  filtros: FiltrosBuscaInteligente,
): ResultadoBuscaInteligente[] {
  const resultados: ResultadoBuscaInteligente[] = []

  for (const l of lancamentos) {
    let relevancia = 0
    const motivos: string[] = []

    // Tipo
    if (filtros.tipo && l.tipo !== filtros.tipo) continue
    if (filtros.efetivado !== undefined && l.efetivado !== filtros.efetivado) continue
    if (filtros.parcelado && !l.parcelado) continue
    if (filtros.somenteCartao && !l.cartao_id) continue
    if (filtros.somenteBanco && l.cartao_id) continue
    if (filtros.cartaoId && l.cartao_id !== filtros.cartaoId) continue
    if (filtros.bancoId && l.banco_id !== filtros.bancoId && l.banco_destino_id !== filtros.bancoId) continue
    if (filtros.categoriaId && l.categoria_id !== filtros.categoriaId) continue

    // Valor
    if (filtros.valorMin !== undefined || filtros.valorMax !== undefined) {
      const min = filtros.valorMin ?? 0
      const max = filtros.valorMax ?? Number.POSITIVE_INFINITY
      if (l.valor < min - 0.001 || l.valor > max + 0.001) continue

      if (filtros.valorExato !== undefined) {
        const diff = Math.abs(l.valor - filtros.valorExato)
        if (diff <= 0.01) {
          relevancia += 60
          motivos.push(`Valor exato (${formatBRL(l.valor)})`)
        } else {
          const proximidade = Math.max(10, Math.round(50 - diff))
          relevancia += proximidade
          motivos.push(`Valor próximo (diferença de ${formatBRL(diff)})`)
        }
      } else {
        relevancia += 30
        motivos.push(`Valor dentro da faixa (${formatBRL(l.valor)})`)
      }
    }

    // Data
    const checkData = correspondeData(l, filtros)
    if (!checkData.ok) continue
    if (checkData.motivo) {
      relevancia += checkData.pontos
      motivos.push(checkData.motivo)
    }

    // Termos livres (busca acento-insensível em descrição, observação, local, categoria, banco, cartão e tags)
    if (filtros.termosDescricao.length > 0) {
      const textoCombinado = normalizarTexto(
        [
          l.descricao,
          l.observacao ?? '',
          l.local_compra ?? '',
          l.categoria?.nome ?? '',
          l.banco?.nome ?? '',
          l.banco?.instituicao ?? '',
          l.cartao?.nome ?? '',
          ...(l.tags ?? []),
        ].join(' '),
      )

      const termosEncontrados = filtros.termosDescricao.filter(t => textoCombinado.includes(t))
      if (termosEncontrados.length === 0) continue

      const descNorm = normalizarTexto(l.descricao)
      const todosNaDescricao = filtros.termosDescricao.every(t => descNorm.includes(t))
      if (todosNaDescricao) {
        relevancia += 45
        motivos.push(`Descrição corresponde a "${filtros.termosDescricao.join(' ')}"`)
      } else {
        relevancia += termosEncontrados.length * 20
        motivos.push(`Encontrado em: ${termosEncontrados.join(', ')}`)
      }
    }

    if (motivos.length === 0) {
      if (filtros.cartaoNome) motivos.push(`Cartão ${filtros.cartaoNome}`)
      else if (filtros.bancoNome) motivos.push(`Conta ${filtros.bancoNome}`)
      else if (filtros.categoriaNome) motivos.push(`Categoria ${filtros.categoriaNome}`)
      else if (filtros.efetivado === false) motivos.push('Lançamento pendente')
      else if (filtros.parcelado) motivos.push('Compra parcelada')
    }

    resultados.push({
      lancamento: l,
      relevancia,
      motivos,
      localizacao: obterLocalizacaoLancamento(l),
    })
  }

  // Ordena por maior relevância e depois data mais recente
  resultados.sort((a, b) => {
    if (b.relevancia !== a.relevancia) return b.relevancia - a.relevancia
    return b.lancamento.data.localeCompare(a.lancamento.data)
  })

  return resultados
}
