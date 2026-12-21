import { STATES } from './states'

export interface Stat {
  orders: number
  revenueCents: number
}

export interface CityOrigin extends Stat {
  name: string
}

export interface StateOrigin extends Stat {
  uf: string
  cities: CityOrigin[]
}

export interface OriginData {
  /** 'demo' enquanto os números são de exemplo; 'orders' quando vierem dos pedidos reais. */
  source: 'demo' | 'orders'
  byUf: Map<string, StateOrigin>
  total: Stat
}

/** "São José" e "sao jose" viram a mesma chave: o endereço do pedido é texto livre. */
export function cityKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Monta os totais a partir de linhas (uf, cidade, pedidos, faturamento). */
export function buildOriginData(
  rows: { uf: string; city: string; orders: number; revenueCents: number }[],
  source: OriginData['source'],
): OriginData {
  const byUf = new Map<string, StateOrigin>()
  const total: Stat = { orders: 0, revenueCents: 0 }
  for (const { uf, city, orders, revenueCents } of rows) {
    const state = byUf.get(uf) ?? { uf, orders: 0, revenueCents: 0, cities: [] }
    state.cities.push({ name: city, orders, revenueCents })
    state.orders += orders
    state.revenueCents += revenueCents
    total.orders += orders
    total.revenueCents += revenueCents
    byUf.set(uf, state)
  }
  for (const s of byUf.values()) s.cities.sort((a, b) => b.orders - a.orders)
  for (const s of STATES) if (!byUf.has(s.uf)) byUf.set(s.uf, { uf: s.uf, orders: 0, revenueCents: 0, cities: [] })
  return { source, byUf, total }
}

// ---------------------------------------------------------------------------
// DADOS DE EXEMPLO — só para ver como o mapa fica. O ponto de troca é `loadOrigins()`:
// quando os pedidos reais forem somados por estado/cidade (endereço do pedido), é só
// devolver `buildOriginData(linhas, 'orders')` no lugar de `demoOrigins()`.
// ---------------------------------------------------------------------------
const DEMO: Record<string, [string, number][]> = {
  SP: [['São Paulo', 412], ['Campinas', 96], ['Guarulhos', 71], ['Santos', 48], ['Ribeirão Preto', 44], ['São José dos Campos', 39], ['Sorocaba', 36], ['Osasco', 33], ['Santo André', 29], ['São Bernardo do Campo', 27], ['Bauru', 18], ['Jundiaí', 17], ['Piracicaba', 15], ['Mogi das Cruzes', 14], ['Franca', 8]],
  RJ: [['Rio de Janeiro', 138], ['Niterói', 31], ['Duque de Caxias', 18], ['Nova Iguaçu', 15], ['Petrópolis', 11], ['Campos dos Goytacazes', 9], ['Volta Redonda', 8]],
  MG: [['Belo Horizonte', 86], ['Uberlândia', 34], ['Contagem', 21], ['Juiz de Fora', 19], ['Betim', 12], ['Montes Claros', 10], ['Poços de Caldas', 7]],
  ES: [['Vitória', 18], ['Vila Velha', 15], ['Serra', 13], ['Cariacica', 6]],
  PR: [['Curitiba', 64], ['Londrina', 27], ['Maringá', 22], ['Ponta Grossa', 12], ['Cascavel', 11], ['São José dos Pinhais', 9]],
  SC: [['Florianópolis', 41], ['Joinville', 29], ['Blumenau', 21], ['Chapecó', 10], ['Itajaí', 9]],
  RS: [['Porto Alegre', 58], ['Caxias do Sul', 20], ['Pelotas', 12], ['Santa Maria', 11], ['Canoas', 10], ['Passo Fundo', 6]],
  BA: [['Salvador', 52], ['Feira de Santana', 17], ['Vitória da Conquista', 10], ['Camaçari', 8], ['Ilhéus', 5]],
  PE: [['Recife', 38], ['Olinda', 12], ['Caruaru', 11], ['Jaboatão dos Guararapes', 9], ['Petrolina', 6]],
  CE: [['Fortaleza', 41], ['Caucaia', 8], ['Juazeiro do Norte', 7], ['Sobral', 5]],
  RN: [['Natal', 19], ['Mossoró', 8], ['Parnamirim', 7]],
  PB: [['João Pessoa', 17], ['Campina Grande', 12], ['Patos', 3]],
  AL: [['Maceió', 15], ['Arapiraca', 5]],
  SE: [['Aracaju', 12], ['Nossa Senhora do Socorro', 3]],
  PI: [['Teresina', 14], ['Parnaíba', 4]],
  MA: [['São Luís', 16], ['Imperatriz', 6], ['Caxias', 3]],
  PA: [['Belém', 24], ['Ananindeua', 8], ['Santarém', 6], ['Marabá', 4]],
  AP: [['Macapá', 6], ['Santana', 2]],
  AM: [['Manaus', 22], ['Parintins', 2]],
  RR: [['Boa Vista', 5]],
  AC: [['Rio Branco', 5]],
  RO: [['Porto Velho', 7], ['Ji-Paraná', 3]],
  TO: [['Palmas', 8], ['Araguaína', 4]],
  MT: [['Cuiabá', 18], ['Várzea Grande', 6], ['Rondonópolis', 7], ['Sinop', 5]],
  MS: [['Campo Grande', 16], ['Dourados', 6], ['Três Lagoas', 3]],
  GO: [['Goiânia', 33], ['Anápolis', 10], ['Aparecida de Goiânia', 12], ['Rio Verde', 4]],
  DF: [['Brasília', 47]],
}

/** Ticket médio fixo por cidade (R$ 70–130), para o exemplo não mudar a cada abertura. */
function demoTicket(city: string): number {
  let h = 0
  for (const ch of city) h = (h * 31 + ch.charCodeAt(0)) % 6007
  return 7000 + (h % 6000)
}

function demoOrigins(): OriginData {
  const rows = Object.entries(DEMO).flatMap(([uf, cities]) =>
    cities.map(([city, orders]) => ({ uf, city, orders, revenueCents: orders * demoTicket(city) })),
  )
  return buildOriginData(rows, 'demo')
}

export async function loadOrigins(): Promise<OriginData> {
  return demoOrigins()
}
