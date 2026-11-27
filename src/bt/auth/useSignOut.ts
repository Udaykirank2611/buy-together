import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { api } from '../data/core'

export function useSignOut() {
  const cache = useQueryClient()
  const router = useRouter()
  return async () => {
    await cache.cancelQueries()
    cache.clear()
    await api.signOut()
    await router.navigate({ to: '/login', replace: true })
  }
}