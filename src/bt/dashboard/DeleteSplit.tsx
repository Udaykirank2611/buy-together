import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { api } from '../data'
import { Dialog, useTask } from './ui'

export function DeleteSplit({ id, title, onDeleted }: {
  id: string
  title: string
  onDeleted?: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  const { run, busy } = useTask()
  const close = () => { if (!busy) setConfirm(false) }
  return (
    <>
      <button type="button" className="bt-text bt-delete-split" aria-haspopup="dialog"
        onClick={() => setConfirm(true)}>
        <Trash2 size={15} /> Delete split offer
      </button>
      {confirm && (
        <Dialog title="Delete this offer?" close={close}>
          <strong>{title}</strong>
          <p>This removes the ad and cancels all reservations. Existing chats will stay. You can’t undo this.</p>
          <div className="bt-row bt-wrap">
            <button type="button" className="bt-btn" disabled={busy} onClick={close}>Cancel</button>
            <button type="button" className="bt-btn bt-danger" disabled={busy} onClick={async () => {
              if (await run(() => api.deleteSplit(id), 'Split offer deleted')) {
                setConfirm(false)
                onDeleted?.()
              }
            }}>
              {busy ? 'Deleting…' : 'Delete offer'}
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
