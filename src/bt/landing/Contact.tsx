import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link } from '@/bt/router'
import { ArrowLeft, CheckCircle2 } from 'lucide-react'
import { api, useMarket } from '../data'
import { Button } from '../components/ui/Button'
import Brand from '../components/Brand'

const feedbackSchema = z.object({
  message: z
    .string()
    .trim()
    .min(6, 'Add a few details for the moderation team.')
    .max(1600),
})
type Feedback = z.infer<typeof feedbackSchema>

export default function Contact() {
  const { user, mode } = useMarket()
  const [sent, setSent] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Feedback>({ resolver: zodResolver(feedbackSchema) })

  async function submit({ message }: Feedback) {
    if (!user) return
    try {
      await api.report('feedback', user.id, message)
      setSent(true)
    } catch (error) {
      setError('root', {
        message:
          error instanceof Error ? error.message : 'Could not submit feedback.',
      })
    }
  }

  return (
    <main className="bt-contact">
      <Link to="/">
        <Brand />
      </Link>
      <h1>Contact the team</h1>
      {mode === 'demo' && (
        <p>Demo submissions are stored in this browser’s moderation queue.</p>
      )}
      {!user ? (
        <>
          <p>Sign in to send feedback to the moderation team.</p>
          <Link className="bt-btn" to="/login?next=%2Fcontact">
            Log in
          </Link>
        </>
      ) : sent ? (
        <div role="status">
          <CheckCircle2 />
          <p>Your feedback was added to the moderation queue.</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit(submit)}>
          <label>
            Your message
            <textarea
              required
              maxLength={1600}
              {...register('message')}
              aria-invalid={!!errors.message}
            />
          </label>
          {(errors.message || errors.root) && (
            <p role="alert">
              {errors.message?.message || errors.root?.message}
            </p>
          )}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Submitting…' : 'Send feedback'}
          </Button>
        </form>
      )}
      <Link className="bt-text-link" to="/">
        <ArrowLeft size={15} />
        Back home
      </Link>
    </main>
  )
}
