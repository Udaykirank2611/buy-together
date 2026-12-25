// Keep the mobile prompts in sync with the website's groupCategories.ts.
export function isVehicleCategory(category: string) {
  return category === 'Cars' || category === 'Bikes and Scooters' || category === 'Bikes'
}

export function postingCategories(categories: readonly string[], isAdmin: boolean) {
  return categories.filter(category => isAdmin || !isVehicleCategory(category))
}

type GroupQuestions = {
  productExample: string
  variantLabel: string
  variantExample: string
  specLabel: string
  specExample: string
  colour?: boolean
}

const questions: Record<string, GroupQuestions> = {
  Cars: {
    productExample: 'Hyundai Creta', variantLabel: 'Trim or variant', variantExample: 'SX',
    specLabel: 'Preferred features', specExample: 'Six airbags, rear camera', colour: true,
  },
  'Bikes and Scooters': {
    productExample: 'TVS iQube', variantLabel: 'Variant', variantExample: 'iQube S',
    specLabel: 'Engine or battery specification', specExample: '3.4 kWh battery', colour: true,
  },
  Fashion: {
    productExample: 'Cotton crew-neck T-shirts', variantLabel: 'Sizes needed', variantExample: 'S, M and L',
    specLabel: 'Fabric or fit', specExample: 'Cotton, relaxed fit', colour: true,
  },
  Groceries: {
    productExample: 'Basmati rice', variantLabel: 'Pack size', variantExample: '5 kg bag',
    specLabel: 'Variety or dietary preference', specExample: 'Wholegrain, organic',
  },
  Electronics: {
    productExample: 'Wireless headphones', variantLabel: 'Model or version', variantExample: 'WH-CH720N',
    specLabel: 'Features needed', specExample: 'Noise cancellation, Bluetooth',
  },
  'Home Appliances': {
    productExample: 'Front-load washing machine', variantLabel: 'Model or type', variantExample: 'Fully automatic',
    specLabel: 'Capacity or features', specExample: '8 kg, five-star energy rating',
  },
  Furniture: {
    productExample: 'Dining table', variantLabel: 'Size or dimensions', variantExample: 'Six-seater, 180 × 90 cm',
    specLabel: 'Material or finish', specExample: 'Solid wood with a matte finish',
  },
  Beauty: {
    productExample: 'Tinted sunscreen', variantLabel: 'Shade or formula', variantExample: 'Medium tint, fragrance-free',
    specLabel: 'Pack size or product preferences', specExample: '50 ml, SPF 50',
  },
  Fitness: {
    productExample: 'Adjustable dumbbells', variantLabel: 'Weight or size', variantExample: '2–12 kg per dumbbell',
    specLabel: 'Equipment features', specExample: 'Rubber-coated plates',
  },
  'Home Improvement': {
    productExample: 'Interior wall paint', variantLabel: 'Size or coverage', variantExample: '10 litre bucket',
    specLabel: 'Finish or features', specExample: 'Washable matte finish', colour: true,
  },
  'Building Materials': {
    productExample: 'Floor tiles', variantLabel: 'Grade or dimensions', variantExample: '600 × 600 mm',
    specLabel: 'Material requirements', specExample: 'Anti-slip vitrified tiles',
  },
}

export function groupQuestions(category: string): GroupQuestions {
  return questions[category] ?? {
    productExample: 'Reusable water bottles', variantLabel: 'Type or size', variantExample: '750 ml',
    specLabel: 'Product preferences', specExample: 'Stainless steel, leakproof lid',
  }
}
