import { useState } from 'react'
import { Link } from '@/bt/router'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  BadgeCheck,
  CalendarCheck,
  Check,
  ChevronDown,
  FileText,
  Flag,
  HeartHandshake,
  LockKeyhole,
  MessageCircle,
  Receipt,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Users,
  UsersRound,
} from 'lucide-react'
import { image, SectionHead } from './common'
const splitSteps = [
  {
    Icon: Search,
    title: 'Discover an offer',
    text: 'Find a multi-buy promotion at a store near you.',
  },
  {
    Icon: UsersRound,
    title: 'Find a compatible buyer',
    text: 'Match on the product, area and quantity you need.',
  },
  {
    Icon: MessageCircle,
    title: 'Coordinate the purchase',
    text: 'Use a private conversation to agree on the details.',
  },
  {
    Icon: Receipt,
    title: 'Split the cost and save',
    text: 'Confirm your share and pay the seller directly.',
  },
]
const groupSteps = [
  {
    Icon: ShoppingBag,
    title: 'Choose a product',
    text: 'Pick the brand, model and variant you want.',
  },
  {
    Icon: Users,
    title: 'Create or join a group',
    text: 'Share your budget, area and purchase window.',
  },
  {
    Icon: CalendarCheck,
    title: 'Gather interested buyers',
    text: 'Build a group with compatible shopping plans.',
  },
  {
    Icon: FileText,
    title: 'Compare seller quotations',
    text: 'Review written prices, conditions and validity.',
  },
  {
    Icon: Store,
    title: 'Buy directly from the seller',
    text: 'Each buyer decides whether to go ahead.',
  },
]
export function Guides() {
  return (
    <>
      <section id="split-guide" className="bt-guide-section">
        <div className="bt-home-wrap bt-section">
          <SectionHead
            eyebrow="Offer splitting"
            title="One offer. Four simple steps."
          />
          <div className="bt-home-steps">
            {splitSteps.map(({ Icon, title, text }, i) => (
              <motion.article
                key={title}
                initial={{ y: 3 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
              >
                <span className="bt-step-icon">
                  <Icon size={23} />
                </span>
                <small>Step {i + 1}</small>
                <h3>{title}</h3>
                <p>{text}</p>
              </motion.article>
            ))}
          </div>
          <p className="bt-guide-note">
            Before you meet, confirm the store’s terms and exactly how the items
            will be divided.
          </p>
        </div>
      </section>
      <section
        id="group-guide"
        className="bt-home-wrap bt-section bt-group-guide"
      >
        <div className="bt-guide-photo">
          <img
            loading="lazy"
            src={image('group-editorial')}
            alt="White compact SUV in a blue showroom"
          />
        </div>
        <div>
          <SectionHead
            eyebrow="How group buying works"
            title="A shared plan for a bigger purchase."
          >
            <span>
              Joining expresses interest. You decide whether to buy after
              reviewing the seller’s terms.
            </span>
          </SectionHead>
          <ol>
            {groupSteps.map(({ title, text }) => (
              <li key={title}>
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  )
}
export function Matching() {
  return (
    <section id="matching" className="bt-home-wrap bt-section">
      <div className="bt-matching">
        <div>
          <p className="bt-home-kicker">
            <SlidersHorizontal size={14} />
            Smart matching
          </p>
          <h2>
            The right buyers.
            <br />
            At the right time.
          </h2>
          <p>
            Our matching rules look at product, variant, location, budget and
            timing. Your preferences and the offer’s availability help narrow
            the list.
          </p>
          <Link className="bt-text-link" to="/dashboard/matches">
            Find my matches <ArrowRight size={16} />
          </Link>
        </div>
        <div className="bt-match-panel">
          <header>
            <span className="bt-round-icon">
              <UsersRound />
            </span>
            <div>
              <strong>Hyundai Creta SX</strong>
              <small>Example matching group</small>
            </div>
          </header>
          {['Ananya', 'Arjun', 'Kavya'].map((name, i) => (
            <div className="bt-match-person" key={name}>
              <img src={image('avatar-' + (i + 1))} loading="lazy" alt="" />
              <div>
                <b>{name}</b>
                <small>
                  {i === 2 ? 'Secunderabad' : 'Hyderabad'} · Next 30 days
                </small>
              </div>
              <span>
                <Check size={12} />
                Same variant
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
const trusts = [
  {
    Icon: BadgeCheck,
    title: 'Verified profiles',
    body: 'A badge requires a recorded verification check.',
  },
  {
    Icon: Store,
    title: 'Dealer verification',
    body: 'Moderators review dealer documents before approving a seller.',
  },
  {
    Icon: Flag,
    title: 'Report suspicious activity',
    body: 'Flag a listing or buyer for a moderation review.',
  },
  {
    Icon: LockKeyhole,
    title: 'Private by default',
    body: 'Your email and phone number stay off public listings.',
  },
  {
    Icon: Receipt,
    title: 'Transparent offers',
    body: 'See the regular price, shared price and the assumptions behind savings.',
  },
  {
    Icon: HeartHandshake,
    title: 'Community guidelines',
    body: 'Meet in public, confirm the terms and treat other buyers with respect.',
  },
]
export function Trust() {
  return (
    <section id="safety" className="bt-pale">
      <div className="bt-home-wrap bt-section">
        <SectionHead
          eyebrow="Trust and safety"
          title="Better deals start with better trust."
        />
        <div className="bt-trust-grid">
          {trusts.map(({ Icon, title, body }) => (
            <article key={title}>
              <Icon size={21} />
              <div>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
const stories = [
  [
    'Diya Rao',
    'Fashion · Hyderabad',
    'A second pair was free, but I only needed one. Splitting two ₹2,400 pairs meant we each paid ₹1,200.',
  ],
  [
    'Arjun M.',
    'Electronics · Bengaluru',
    'Our laptop group compared the warranty and delivery dates together before deciding which quote suited each of us.',
  ],
  [
    'Kavya Shah',
    'Cars · Pune',
    'Finding other buyers who wanted the same variant made it easier to ask dealers for a written quote.',
  ],
  [
    'Rohan Sen',
    'Groceries · Mumbai',
    'Three of us shared a ₹2,100 pantry pack worth ₹2,700. That saved each household ₹200.',
  ],
]
export function Stories() {
  return (
    <section className="bt-home-wrap bt-section">
      <SectionHead
        eyebrow="Fictional community stories"
        title="Savings, in good company."
      />
      <div className="bt-story-grid">
        {stories.map(([name, category, quote], i) => (
          <figure key={name}>
            <span className="bt-quote-mark" aria-hidden="true">
              “
            </span>
            <blockquote>{quote}</blockquote>
            <figcaption>
              <img loading="lazy" src={image('avatar-' + (i + 1))} alt="" />
              <span>
                <b>{name}</b>
                <small>{category}</small>
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  )
}
const answers = [
  ['How can I find a room or roommate?', 'Open Room Sharing to browse by locality, budget and availability. Post a requirement to find someone who wants the same living arrangement.'],
  ['How do I contact a room poster?', 'Open the listing, choose I’m Interested and enter your move-in plans. When the poster accepts, you can message privately in your dashboard.'],
  ['How do I check room expenses and report concerns?', 'Review the individual rent, estimated monthly expenses and deposit on the listing. Confirm the amounts during a visit. Choose Report on the listing if the details appear misleading.'],
  [
    'What is Dealationship?',
    'A local marketplace where people share store offers and form buying groups for larger purchases.',
  ],
  [
    'How does offer splitting work?',
    'Find a promotion, join another shopper and agree on quantities. Confirm the store’s terms, then pay your own share directly to the seller.',
  ],
  [
    'How do car buying groups work?',
    'Choose a model, variant and purchase window. Once a group reaches its target, the organizer can request written dealer quotations for buyers to compare.',
  ],
  [
    'Can I join multiple buying groups?',
    'Yes. You can track each group in My Groups and leave when your plans change.',
  ],
  [
    'Are discounts guaranteed?',
    'A target discount is the group’s goal. A dealer quotation has its own validity, minimum buyer count, charges and conditions.',
  ],
  [
    'Do I pay through Dealationship?',
    'Every buyer pays the seller directly. Dealationship facilitates discovery, matching and coordination.',
  ],
  [
    'How are dealerships contacted?',
    'A group organizer requests quotations. A moderator coordinates with participating dealers and records written terms for comparison.',
  ],
  [
    'Can I leave a group?',
    'Yes. Open the group detail page and choose Leave group. Your place is released for another interested buyer.',
  ],
  [
    'How are nearby users found?',
    'Choose a city or allow location access. Discovery uses approximate public shopping locations and your selected radius.',
  ],
  [
    'How are savings calculated?',
    'For equal shares, subtract the offer total from the regular total and divide by the number of participants. Use item allocation for unequal shares.',
  ],
  [
    'How does matching work?',
    'Explainable rules compare your product interests, area, purchase timeline, budget and preferences. Closed or expired listings are excluded.',
  ],
  [
    'Is my phone number visible to others?',
    'Phone numbers and email addresses are private by default. Use the in-app conversation to coordinate.',
  ],
]
export function FAQ() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <section id="faq" className="bt-home-wrap bt-section bt-faq">
      <div>
        <p className="bt-home-kicker">Frequently asked questions</p>
        <h2>
          A few things
          <br />
          you might ask.
        </h2>
      </div>
      <div>
        {answers.map(([q, a], i) => (
          <article key={q} className={open === i ? 'opened' : ''}>
            <h3>
              <button
                aria-expanded={open === i}
                aria-controls={'answer-' + i}
                onClick={() => setOpen(open === i ? null : i)}
              >
                {q}
                <ChevronDown size={17} />
              </button>
            </h3>
            <div id={'answer-' + i} hidden={open !== i}>
              <p>{a}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
