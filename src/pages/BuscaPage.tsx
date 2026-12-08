import { useNavigate } from 'react-router-dom'
import { useStore } from '../lib/store'
import { Screen } from '../ui/Screen'
import { BuscaInteligentePanel } from '../components/busca/BuscaInteligenteModal'
import type { LocalizacaoLancamento } from '../lib/buscaInteligente'

export function BuscaPage() {
  const navigate = useNavigate()
  const { setFiltroMes, setFiltroAno } = useStore()

  function handleAbrirRegistro(rota: string, localizacao: LocalizacaoLancamento) {
    setFiltroMes(localizacao.mes)
    setFiltroAno(localizacao.ano)
    navigate(rota)
  }

  return (
    <Screen
      title="Busca Inteligente"
      subtitle="Consulte lançamentos em todas as contas, cartões e períodos"
      onBack
    >
      <BuscaInteligentePanel
        abrirEmNovaAba={false}
        onAbrirRegistro={handleAbrirRegistro}
      />
    </Screen>
  )
}
