import { useState } from 'react'
import { Link } from '@/bt/router'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  Linkedin,
  MessageCircle,
  UsersRound,
} from 'lucide-react'
import Brand from '../components/Brand'
import { Dialog } from '../components/ui/Dialog'
import { catalog } from './common'
const policies = {
  Privacy: [
    'Public listings show product details and approximate shopping areas. Your private phone number and email address are used for authentication.',
    'Group discussions and direct messages are available to conversation participants. Use Profile and Settings to manage your preferences, blocked users and account deletion.',
    'The local demo keeps fictional marketplace data and demo sign-ins in this browser.',
  ],
  Terms: [
    'You choose whether to join an offer, express interest in a quote or purchase from a seller. Joining a group records interest.',
    'The seller sets stock availability, final prices, taxes, payment terms and warranties. Check the written quotation and validity date before buying.',
    'Each buyer pays the seller directly. Dealationship facilitates discovery and communication.',
  ],
  Contact: [
    'For a listing concern, open its detail page and choose Report. For a conversation concern, open the member’s profile or the conversation menu.',
    'To share a general issue with the moderation team, sign in and use the contact form below.',
  ],
}
export function Closing({ city }: { city: string }) {
  const [info, setInfo] = useState<keyof typeof policies | null>(null),
    [share, setShare] = useState(false),
    [copied, setCopied] = useState(false)
  const url = window.location.origin
  return (
    <>
      <section className="bt-convert">
        <div className="bt-home-wrap">
          <div>
            <h2>
              A better deal is
              <br />
              better together.
            </h2>
            <p>
              Join people near you who want the same products, share offers, and
              discover the power of buying together.
            </p>
          </div>
          <div className="bt-convert-actions">
            <Link className="bt-btn" to={catalog('offers', city)}>
              Find my next deal
              <ArrowRight />
            </Link>
            <Link className="bt-btn outline" to="/dashboard/groups/new">
              <UsersRound />
              Create a buying group
            </Link>
          </div>
        </div>
      </section>
      <footer className="bt-footer">
        <div className="bt-home-wrap">
          <div className="bt-footer-grid">
            <div>
              <a href="#top" aria-label="Dealationship home">
                <Brand />
              </a>
              <p>Buy together. Save together.</p>
              <small>Local offer splitting and group buying.</small>
            </div>
            <div>
              <h3>Product</h3>
              <a href="#deals">Explore deals</a>
              <a href="#group-buying">Buying groups</a>
              <a href="#calculator">Savings calculator</a>
              <a href="#how-it-works">How it works</a>
            </div>
            <div>
              <h3>Categories</h3>
              {['Cars', 'Bikes and Scooters', 'Electronics', 'Fashion'].map(
                (c, i) => (
                  <Link
                    key={c}
                    to={catalog(i < 2 ? 'groups' : 'offers', city, c)}
                  >
                    {c}
                  </Link>
                ),
              )}
              <Link to="/rooms">Room Sharing</Link>
              <Link to="/travel">Travel &amp; Tourism</Link>
              <Link to="/travel#waitlist">Early Access</Link>
            </div>
            <div>
              <h3>Community</h3>
              <a href="#safety">Trust and safety</a>
              <Link to="/rooms/safety">Roommate Safety Guide</Link>
              <Link to="/rooms/safety#report-a-listing">Report a Listing</Link>
              <a href="#faq">Frequently asked questions</a>
              <button onClick={() => setInfo('Contact')}>Contact</button>
              <button onClick={() => setShare(true)}>
                Share Dealationship <ArrowUpRight size={12} />
              </button>
            </div>
          </div>
          <div className="bt-footer-bottom">
            <span>© {new Date().getFullYear()} Dealationship</span>
            <div>
              <button onClick={() => setInfo('Privacy')}>Privacy</button>
              <button onClick={() => setInfo('Terms')}>Terms</button>
            </div>
          </div>
        </div>
      </footer>
      <Dialog
        open={info !== null}
        onOpenChange={(v) => !v && setInfo(null)}
        title={info || ''}
      >
        {info && policies[info].map((s) => <p key={s}>{s}</p>)}
        {info === 'Contact' && (
          <Link to="/contact" className="bt-btn">
            Contact the team <ArrowRight />
          </Link>
        )}
      </Dialog>
      <Dialog
        open={share}
        onOpenChange={setShare}
        title="Share Dealationship"
        description="Invite someone to explore offers and buying groups."
      >
        <div className="bt-share-links">
          <a
            target="_blank"
            rel="noreferrer"
            href={
              'https://wa.me/?text=' +
              encodeURIComponent('Explore Dealationship with me. ' + url)
            }
          >
            <MessageCircle size={17} />
            WhatsApp
          </a>
          <a
            target="_blank"
            rel="noreferrer"
            href={
              'https://www.linkedin.com/sharing/share-offsite/?url=' +
              encodeURIComponent(url)
            }
          >
            <Linkedin size={17} />
            LinkedIn
          </a>
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url)
                setCopied(true)
              } catch {
                setCopied(false)
                window.prompt('Copy this link', url)
              }
            }}
          >
            {copied ? <Check size={17} /> : <Copy size={17} />}{' '}
            {copied ? 'Copied' : 'Copy link'}
          </button>
        </div>
      </Dialog>
    </>
  )
}
