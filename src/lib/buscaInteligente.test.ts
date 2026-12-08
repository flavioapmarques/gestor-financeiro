import { describe, expect, it } from 'vitest'
import {
  interpretarConsultaBusca,
  filtrarEOrdenarResultadosBusca,
  obterLocalizacaoLancamento,
} from './buscaInteligente'
import type { Banco, Cartao, Categoria, Lancamento } from './supabase'

function criarLancamento(overrides: Partial<Lancamento> = {}): Lancamento {
  return {
    id: 'l-1',
    user_id: 'u-1',
    tipo: 'despesa',
    descricao: 'Supermercado Central',
    valor: 347.9,
    data: '2026-11-15',
    parcelado: false,
    recorrente: false,
    efetivado: true,
    created_at: '2026-11-15T12:00:00Z',
    updated_at: '2026-11-15T12:00:00Z',
    banco_id: 'b-1',
    banco: {
      id: 'b-1',
      user_id: 'u-1',
      nome: 'Conta Corrente',
      instituicao: 'Banco do Brasil',
      tipo: 'corrente',
      saldo_inicial: 0,
      data_saldo_inicial: '2026-01-01',
      cor: '#F5C842',
      icone: 'landmark',
      ativo: true,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    categoria_id: 'cat-1',
    categoria: {
      id: 'cat-1',
      user_id: 'u-1',
      nome: 'Alimentação',
      tipo: 'despesa',
      cor: '#FF6B7A',
      icone: 'utensils',
      created_at: '2026-01-01T00:00:00Z',
    },
    ...overrides,
  }
}

const bancosMock: Banco[] = [
  {
    id: 'b-1',
    user_id: 'u-1',
    nome: 'Conta Principal',
    instituicao: 'Banco do Brasil',
    tipo: 'corrente',
    saldo_inicial: 1000,
    data_saldo_inicial: '2026-01-01',
    cor: '#F5C842',
    icone: 'landmark',
    ativo: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
]

const cartoesMock: Cartao[] = [
  {
    id: 'c-1',
    user_id: 'u-1',
    nome: 'Inter Black',
    banco: 'Inter',
    bandeira: 'mastercard',
    limite: 10000,
    dia_fechamento: 25,
    dia_vencimento: 5,
    cor: '#FF7A00',
    ativo: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
]

const categoriasMock: Categoria[] = [
  {
    id: 'cat-1',
    user_id: 'u-1',
    nome: 'Alimentação',
    tipo: 'despesa',
    cor: '#FF6B7A',
    icone: 'utensils',
    created_at: '2026-01-01T00:00:00Z',
  },
]

describe('Busca Inteligente de Lançamentos', () => {
  it('interpreta pergunta de valor exato: "Existe algum lançamento de R$ 347,90?"', () => {
    const filtros = interpretarConsultaBusca('Existe algum lançamento de R$ 347,90?')
    expect(filtros.temCriterio).toBe(true)
    expect(filtros.valorExato).toBe(347.9)
    expect(filtros.valorAproximado).toBe(false)
    expect(filtros.termosDescricao).toEqual([])

    const lista = [
      criarLancamento({ id: 'l-exato', valor: 347.9 }),
      criarLancamento({ id: 'l-outro', valor: 120.0 }),
    ]
    const resultados = filtrarEOrdenarResultadosBusca(lista, filtros)
    expect(resultados).toHaveLength(1)
    expect(resultados[0].lancamento.id).toBe('l-exato')
    expect(resultados[0].motivos.some(m => m.includes('Valor exato'))).toBe(true)
  })

  it('interpreta pergunta de valor aproximado: "Procure uma compra de aproximadamente R$ 350."', () => {
    const filtros = interpretarConsultaBusca('Procure uma compra de aproximadamente R$ 350.')
    expect(filtros.valorAproximado).toBe(true)
    expect(filtros.valorExato).toBe(350)
    expect(filtros.tipo).toBe('despesa')
    expect(filtros.valorMin).toBe(315)
    expect(filtros.valorMax).toBe(385)

    const lista = [
      criarLancamento({ id: 'l-proximo', valor: 347.9, tipo: 'despesa' }),
      criarLancamento({ id: 'l-exato-350', valor: 350.0, tipo: 'despesa' }),
      criarLancamento({ id: 'l-receita', valor: 350.0, tipo: 'receita' }),
      criarLancamento({ id: 'l-longe', valor: 500.0, tipo: 'despesa' }),
    ]
    const resultados = filtrarEOrdenarResultadosBusca(lista, filtros)
    expect(resultados.map(r => r.lancamento.id)).toEqual(['l-exato-350', 'l-proximo'])
  })

  it('interpreta busca por data sem ano: "Existe alguma movimentação no dia 15/11?" sem confundir com valor', () => {
    const filtros = interpretarConsultaBusca('Existe alguma movimentação no dia 15/11?')
    expect(filtros.diaMes).toEqual({ dia: 15, mes: 11 })
    expect(filtros.valorExato).toBeUndefined()
    expect(filtros.valorMin).toBeUndefined()
    expect(filtros.termosDescricao).toEqual([])

    const lista = [
      criarLancamento({ id: 'l-2026', data: '2026-11-15' }),
      criarLancamento({ id: 'l-2025', data: '2025-11-15' }),
      criarLancamento({ id: 'l-fatura', data: '2026-10-28', data_vencimento_parcela: '2026-11-15', cartao_id: 'c-1' }),
      criarLancamento({ id: 'l-outra', data: '2026-11-16' }),
    ]
    const resultados = filtrarEOrdenarResultadosBusca(lista, filtros)
    expect(resultados).toHaveLength(3)
    expect(resultados.map(r => r.lancamento.id)).toContain('l-2026')
    expect(resultados.map(r => r.lancamento.id)).toContain('l-2025')
    expect(resultados.map(r => r.lancamento.id)).toContain('l-fatura')
  })

  it('interpreta busca por descrição: "Procure um lançamento com descrição supermercado."', () => {
    const filtros = interpretarConsultaBusca('Procure um lançamento com descrição supermercado.')
    expect(filtros.termosDescricao).toEqual(['supermercado'])

    const lista = [
      criarLancamento({ id: 'l-super', descricao: 'Supermercado Pão de Açúcar' }),
      criarLancamento({ id: 'l-farm', descricao: 'Farmácia Popular' }),
    ]
    const resultados = filtrarEOrdenarResultadosBusca(lista, filtros)
    expect(resultados).toHaveLength(1)
    expect(resultados[0].lancamento.id).toBe('l-super')
  })

  it('faz correspondência acento-insensível na descrição (ex.: "farmacia" encontra "Farmácia")', () => {
    const filtros = interpretarConsultaBusca('farmacia')
    const lista = [
      criarLancamento({ id: 'l-farm', descricao: 'Farmácia São João' }),
      criarLancamento({ id: 'l-outro', descricao: 'Padaria Central' }),
    ]
    const resultados = filtrarEOrdenarResultadosBusca(lista, filtros)
    expect(resultados).toHaveLength(1)
    expect(resultados[0].lancamento.id).toBe('l-farm')
  })

  it('identifica intenção de investigar duplicados: "Onde está o lançamento identificado como duplicado?"', () => {
    const filtros = interpretarConsultaBusca('Onde está o lançamento identificado como duplicado?')
    expect(filtros.intencao).toBe('investigar_duplicados')
    expect(filtros.temCriterio).toBe(true)
    expect(filtros.termosDescricao).toEqual([])
  })

  it('reconhece banco, cartão, status pendente e faixas de valor', () => {
    const fCartao = interpretarConsultaBusca('Compras pendentes no Inter Black acima de R$ 200', {
      bancos: bancosMock,
      cartoes: cartoesMock,
      categorias: categoriasMock,
    })
    expect(fCartao.cartaoId).toBe('c-1')
    expect(fCartao.efetivado).toBe(false)
    expect(fCartao.tipo).toBe('despesa')
    expect(fCartao.valorMin).toBe(200)

    const fBanco = interpretarConsultaBusca('Receitas no Banco do Brasil entre 100 e 500', {
      bancos: bancosMock,
      cartoes: cartoesMock,
    })
    expect(fBanco.bancoId).toBe('b-1')
    expect(fBanco.tipo).toBe('receita')
    expect(fBanco.valorMin).toBe(100)
    expect(fBanco.valorMax).toBe(500)
  })

  it('gera localização e rota correta para lançamento bancário e lançamento em cartão com fatura em mês posterior', () => {
    const lancBanco = criarLancamento({
      id: 'l-banco-1',
      data: '2026-11-15',
      banco_id: 'b-1',
      cartao_id: undefined,
    })
    const locBanco = obterLocalizacaoLancamento(lancBanco)
    expect(locBanco.isCartao).toBe(false)
    expect(locBanco.mes).toBe(11)
    expect(locBanco.ano).toBe(2026)
    expect(locBanco.rota).toContain('/lancamentos?mes=11&ano=2026')
    expect(locBanco.rota).toContain('destaque=l-banco-1')

    const lancCartao = criarLancamento({
      id: 'l-cartao-1',
      data: '2026-10-28',
      data_vencimento_parcela: '2026-12-05',
      banco_id: undefined,
      banco: undefined,
      cartao_id: 'c-1',
      cartao: cartoesMock[0],
    })
    const locCartao = obterLocalizacaoLancamento(lancCartao)
    expect(locCartao.isCartao).toBe(true)
    expect(locCartao.mes).toBe(12)
    expect(locCartao.ano).toBe(2026)
    expect(locCartao.caminhoTexto).toContain('Inter Black')
    expect(locCartao.rota).toBe('/cartoes/c-1?mes=12&ano=2026&destaque=l-cartao-1')
  })
})
