import { cities, cityCoordinates, localities } from './domain'
import type {
  Market,
  Offer,
  Group,
  Profile,
  Dealer,
  Quote,
  Notice,
  Conversation,
  Message,
  Activity,
} from './types'

export const demoId = (type: number, n: number) =>
  `b7000000-0000-4000-8${String(type).padStart(3, '0')}-${String(n + 1).padStart(12, '0')}`
const day = 86400000
export const defaultImage = (category: string) =>
  '/images/' +
  ({
    Fashion: 'sneakers',
    Electronics: 'earbuds',
    Groceries: 'grocery',
    Cars: 'car',
    'Bikes and Scooters': 'bike',
    Beauty: 'perfume',
    Fitness: 'protein',
  }[category] || 'home') +
  '.webp'
const splitProducts = [
  [
    'Nike Air Max',
    'Nike',
    'Fashion',
    'Nike Store',
    'Buy 1 Get 1',
    'sneakers',
    4995,
    4995,
    2,
  ],
  [
    'Adidas Essentials T-Shirts',
    'Adidas',
    'Fashion',
    'Sport Central',
    'Buy 2 Get 30% Off',
    'shirt',
    1499,
    2098.6,
    2,
  ],
  [
    'Samsung Galaxy Buds FE',
    'Samsung',
    'Electronics',
    'Circuit Avenue',
    'Bundle Offer',
    'earbuds',
    6999,
    10998,
    2,
  ],
  [
    'Pantry Essentials Family Pack',
    'Everyday Harvest',
    'Groceries',
    'Green Basket',
    'Bulk Savings',
    'grocery',
    950,
    2280,
    3,
  ],
  [
    'Weekend Perfume Trio',
    'Bloom',
    'Beauty',
    'The Scent Room',
    'Buy 2 Get 1',
    'perfume',
    1500,
    3000,
    3,
  ],
  [
    'Whey Protein Multi-Pack',
    'PureFuel',
    'Fitness',
    'Fit Pantry',
    'Multi-Pack Offer',
    'protein',
    2199,
    5499,
    3,
  ],
  [
    'Coffee Tasting Gift Box',
    'South Roast',
    'Groceries',
    'Roast House',
    'Combo Discount',
    'coffee',
    850,
    1299,
    2,
  ],
  [
    'Home Cleaning Essentials',
    'Bright Home',
    'Home Appliances',
    'House & Home',
    'Bulk Offer',
    'cleaning',
    649,
    999,
    2,
  ],
  [
    'Linen Cushion Set',
    'Loom',
    'Furniture',
    'Loom Studio',
    'Family Pack',
    'home',
    1100,
    1699,
    2,
  ],
  [
    'Cordless Tool Kit',
    'Workshop',
    'Home Improvement',
    'Build Store',
    'Bundle Offer',
    'home',
    4900,
    7999,
    2,
  ],
  [
    'Ceramic Tile Boxes',
    'Clay Studio',
    'Building Materials',
    'Build Store',
    'Bulk Savings',
    'home',
    1100,
    4600,
    5,
  ],
] as const
const groupProducts = [
  [
    'Hyundai Creta',
    'Hyundai',
    'Cars',
    'SX',
    'Petrol',
    'Automatic',
    'car',
    1750000,
    40000,
    10,
  ],
  [
    'Kia Seltos',
    'Kia',
    'Cars',
    'HTX',
    'Diesel',
    'Automatic',
    'seltos',
    1850000,
    45000,
    8,
  ],
  [
    'Mahindra XUV 3XO',
    'Mahindra',
    'Cars',
    'AX5',
    'Petrol',
    'Manual',
    'xuv',
    1280000,
    35000,
    8,
  ],
  [
    'Tata Nexon',
    'Tata',
    'Cars',
    'Creative',
    'Petrol',
    'Manual',
    'nexon',
    1150000,
    30000,
    10,
  ],
  [
    'Maruti Suzuki Fronx',
    'Maruti Suzuki',
    'Cars',
    'Delta+',
    'Petrol',
    'Automatic',
    'fronx',
    980000,
    25000,
    10,
  ],
  [
    'Honda City',
    'Honda',
    'Cars',
    'VX',
    'Petrol',
    'CVT',
    'city',
    1590000,
    38000,
    8,
  ],
  [
    'Royal Enfield Classic 350',
    'Royal Enfield',
    'Bikes and Scooters',
    'Cruiser',
    'Petrol',
    'Manual',
    'bike',
    230000,
    8000,
    6,
  ],
  [
    'Honda Activa',
    'Honda',
    'Bikes and Scooters',
    'Commuter',
    'Petrol',
    'Automatic',
    'activa',
    94000,
    4000,
    8,
  ],
  [
    'TVS Apache RTR',
    'TVS',
    'Bikes and Scooters',
    'Sports',
    'Petrol',
    'Manual',
    'apache',
    155000,
    6000,
    7,
  ],
  [
    'Bajaj Pulsar',
    'Bajaj',
    'Bikes and Scooters',
    'Commuter',
    'Petrol',
    'Manual',
    'pulsar',
    142000,
    5000,
    8,
  ],
  [
    'Yamaha R15',
    'Yamaha',
    'Bikes and Scooters',
    'Sports',
    'Petrol',
    'Manual',
    'r15',
    210000,
    7500,
    8,
  ],
  [
    'Ather Electric Scooter',
    'Ather',
    'Bikes and Scooters',
    '450X',
    'Electric',
    'Automatic',
    'ather',
    165000,
    6000,
    7,
  ],
  [
    'Lenovo IdeaPad Slim',
    'Lenovo',
    'Electronics',
    '16 GB',
    '',
    '',
    'electronics',
    68500,
    5000,
    6,
  ],
  [
    'Energy Saver Refrigerator',
    'Whirlpool',
    'Home Appliances',
    'Double door',
    '',
    '',
    'home',
    43500,
    3500,
    6,
  ],
  [
    'Modular Dining Table',
    'Loom',
    'Furniture',
    'Oak, six seats',
    '',
    '',
    'home',
    52000,
    3500,
    5,
  ],
] as const
export interface DemoStore {
  ratings?: { offerId: string; author: string; recipient: string; stars: number }[]
  profiles: Profile[]
  offers: Offer[]
  groups: Group[]
  dealers: Dealer[]
  quotes: Quote[]
  notifications: Notice[]
  conversations: Conversation[]
  messages: Message[]
  activities: Activity[]
  reports: Market['reports']
  groupMembers: Market['groupMembers']
  carInterestContacts: { groupId: string; userId: string; phone: string }[]
  offerMembers: Market['offerMembers']
  pastOfferMembers?: { offerId: string; userId: string; pieces: number; removed: boolean }[]
  conversationMembers: Market['conversationMembers']
  saved: { kind: 'offer' | 'group'; targetId: string; userId: string }[]
  interests: { quoteId: string; userId: string }[]
  blocks: { userId: string; targetId: string }[]
  accounts: {
    id: string
    email: string
    salt: string
    hash: string
    phone?: string
  }[]
  auditLogs: {
    id: string
    actorId: string
    action: string
    targetId: string
    createdAt: string
  }[]
}
export function makeSeed(now = Date.now()): DemoStore {
  const date = (offset: number) => new Date(now + offset * day).toISOString()
  const first = [
    'Aarav',
    'Diya',
    'Isha',
    'Kabir',
    'Meera',
    'Arjun',
    'Kavya',
    'Nikhil',
    'Ananya',
    'Rohan',
  ]
  const last = ['Rao', 'Sen', 'Iyer', 'Shah', 'Menon', 'Kapoor']
  const profiles: Profile[] = Array.from({ length: 60 }, (_, i) => ({
    id: demoId(1, i),
    name:
      i === 0
        ? 'Aarav Rao'
        : i === 1
          ? 'Diya Sen'
          : first[i % 10] + ' ' + last[Math.floor(i / 10)],
    city: cities[i < 12 ? 0 : i % 6],
    state: i < 12 ? 'Telangana' : '',
    interests: [i % 2 ? 'Fashion' : 'Cars', 'Electronics'],
    avatar: '',
    status: 'active',
    verified: false,
    completed: 0,
    preferences: {},
    createdAt: date(-84 + i),
  }))
  const place = (i: number, hyd: number) => {
    const city = cities[i < hyd ? 0 : 1 + (i % 5)],
      p = localities[i % 6]
    return city === 'Hyderabad'
      ? { city, area: p.name, lat: p.lat, lng: p.lng }
      : {
          city,
          area: city + ' centre',
          lat: cityCoordinates[city][0],
          lng: cityCoordinates[city][1],
        }
  }
  const offers: Offer[] = Array.from({ length: 50 }, (_, i) => {
    const [
      title,
      brand,
      category,
      store,
      offerType,
      img,
      originalPrice,
      totalPrice,
      qty,
    ] = splitProducts[i % splitProducts.length]
    return {
      id: demoId(2, i),
      title,
      brand,
      category,
      store,
      offerType,
      originalPrice,
      totalPrice,
      quantity: qty,
      capacity: qty,
      minParticipants: 2,
      joined: 1 + (i % 3 === 1 && qty > 2 ? 1 : 0),
      status: 'Open',
      ownerId: demoId(1, 2 + (i % 50)),
      image: '/images/' + img + '.webp',
      ...place(i, 16),
      meetingArea: 'Store entrance',
      description:
        'Share this in-store promotion with another shopper. Confirm stock and the offer terms with the store before travelling.',
      createdAt: date(-i / 5),
      expiresAt: date(5 + (i % 21)),
    }
  })
  const groups: Group[] = Array.from({ length: 35 }, (_, i) => {
    const [
      title,
      brand,
      category,
      variant,
      fuel,
      transmission,
      img,
      budget,
      targetDiscount,
      capacity,
    ] = groupProducts[i % groupProducts.length]
    const joined =
      i === 0 ? 8 : i % 5 === 2 ? capacity : 1 + (i % Math.max(1, capacity - 1))
    return {
      id: demoId(3, i),
      title,
      brand,
      category,
      variant,
      fuel,
      transmission,
      budget,
      targetDiscount,
      capacity,
      joined,
      windowDays: 30 + 15 * (i % 3),
      ownerId: demoId(1, 2 + (i % 50)),
      ...place(i, 15),
      image: '/images/' + img + '.webp',
      description:
        'Local buyers comparing options and looking for a written group quotation. Each buyer decides and pays the seller directly.',
      createdAt: date(-i / 3),
      status: joined === capacity ? 'Quotes Received' : 'Recruiting',
      color: 'Flexible',
      spec: variant,
      condition: 'New',
      flexible: true,
      radius: 25,
    }
  })
  const groupMembers = groups.flatMap((g, i) =>
    Array.from({ length: g.joined }, (_, j) => ({
      groupId: g.id,
      userId: demoId(1, 2 + ((i + j) % 57)),
    })),
  )
  const offerMembers = offers.flatMap((o, i) =>
    Array.from({ length: o.joined }, (_, j) => ({
      offerId: o.id,
      userId: demoId(1, 2 + ((i + j) % 57)),
    })),
  )
  const dealers: Dealer[] = Array.from({ length: 12 }, (_, i) => ({
    id: demoId(4, i),
    name:
      ['Juniper', 'Maple', 'Cedar', 'Willow', 'Birch', 'Elm'][i % 6] +
      (i < 6 ? ' Motors' : ' Collective'),
    location: cities[i % 6],
    status: 'verified',
    createdAt: date(-60 + i),
  }))
  const quoteGroups = groups.filter((g) => g.status === 'Quotes Received')
  const quotes: Quote[] = Array.from({ length: 25 }, (_, i) => {
    const g = quoteGroups[i % quoteGroups.length],
      d = dealers[i % 12],
      discount = Math.round(g.targetDiscount * (0.75 + (i % 4) / 10))
    return {
      id: demoId(5, i),
      groupId: g.id,
      dealerId: d.id,
      dealerName: d.name,
      location: d.location,
      product: g.title + ' ' + g.variant,
      basePrice: g.budget,
      discount,
      charges: 1000,
      taxes: 0,
      insurance: 0,
      finalAmount: g.budget - discount + 1000,
      validUntil: date(12 + (i % 9)),
      minimumBuyers: g.capacity,
      terms:
        'Fictional illustration. Base includes applicable taxes. Registration and optional insurance are excluded.',
      createdAt: date(-2 - i / 25),
    }
  })
  const notifications: Notice[] = Array.from({ length: 100 }, (_, i) => ({
    id: demoId(6, i),
    userId: profiles[i % 60].id,
    title: 'New local buying group',
    body: groups[i % 35].title + ' is gathering interested buyers.',
    link: '/dashboard/groups/' + groups[i % 35].id,
    read: i % 3 === 0,
    createdAt: date(-i / 12),
  }))
  const conversations: Conversation[] = [
    {
      id: demoId(7, 0),
      kind: 'direct',
      targetId: profiles[2].id,
      title: 'Shopping plans',
      createdAt: date(-1),
    },
  ]
  return {
    profiles,
    offers,
    groups,
    dealers,
    quotes,
    notifications,
    conversations,
    groupMembers,
    carInterestContacts: [],
    offerMembers,
    conversationMembers: [0, 2].map((i) => ({
      conversationId: conversations[0].id,
      userId: profiles[i].id,
      lastRead: date(-2),
    })),
    messages: [
      {
        id: demoId(8, 0),
        conversationId: conversations[0].id,
        senderId: profiles[2].id,
        body: 'Hi Aarav! I am comparing the weekend offers around Madhapur. Which one caught your eye?',
        attachment: '',
        createdAt: date(-0.5),
      },
    ],
    activities: profiles.map((p, i) => ({
      id: demoId(9, i),
      userId: p.id,
      body: 'Joined the Dealationship community',
      createdAt: p.createdAt,
    })),
    saved: [],
    interests: [],
    blocks: [],
    accounts: [],
    reports: [],
    auditLogs: [],
  }
}
