import type { Product } from '../api/types'

// O carrinho antigo guardava o nome do produto, mas não o SKU.
const names: Record<string, string> = {
  'ART-001': 'Tinta Guache 12 cores',
  'ART-002': 'Aquarela 24 pastilhas',
  'ART-003': 'Lápis de Cor 48 cores',
  'ART-004': 'Kit de Pincéis 8 peças',
  'ART-005': 'Tela de Pintura 30x40 cm',
  'CAD-001': 'Caderno Universitário 10 Matérias',
  'CAD-002': 'Caderno Brochura Capa Dura A5',
  'CAD-003': 'Caderno Pontilhado Bullet Journal',
  'CAD-004': 'Caderno Espiral Colegial 96 folhas',
  'CAD-005': 'Sketchbook A4 Papel 120g',
  'CAN-001': 'Caneta Esferográfica Azul (caixa com 50)',
  'CAN-002': 'Caneta Gel Pastel Kit 10 cores',
  'CAN-003': 'Marca-texto Neon Kit 6 cores',
  'CAN-004': 'Lapiseira 0.7 mm Metal',
  'CAN-005': 'Lápis Grafite HB (caixa com 12)',
  'CAN-006': 'Caneta Pincel Brush 12 cores',
  'ESC-001': 'Papel Sulfite A4 (500 folhas)',
  'ESC-002': 'Pasta Arquivo AZ Lombo Largo',
  'ESC-003': 'Grampeador Médio 26/6',
  'ESC-004': 'Post-it Kit Colorido',
  'ESC-005': 'Calculadora de Mesa 12 dígitos',
  'ESC-006': 'Fita Adesiva Transparente (kit 6)',
  'MOC-001': 'Mochila Escolar Reforçada',
  'MOC-002': 'Estojo Triplo Zíper',
  'MOC-003': 'Mochila Notebook Executiva',
  'MOC-004': 'Lancheira Térmica',
}

export type PhotoProduct = Pick<Product, 'name' | 'imageUrl'> & { sku?: string }

export function catalogPhoto(product: PhotoProduct) {
  const sku = product.sku ?? Object.keys(names).find((key) => names[key] === product.name)
  return sku && Object.hasOwn(names, sku) ? `/produtos/${sku}.webp` : undefined
}
