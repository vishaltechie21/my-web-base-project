import { useQuery } from '@tanstack/react-query'
import { UserService } from '@shared/api/userService'
import { useDebounce } from '@shared/hooks/useDebounce'
import { validateEmailFormat } from '@shared/utils/inputSanitizers'

/**
 * Asks once, after the typing stops, whether a login email is still free.
 * The answer is cached per email, so several fields can ask about the same one.
 */
export function useEmailAvailability(input: string) {
  const email = input.trim().toLowerCase()
  const settled = useDebounce(email, 500)
  const valid = email.length > 0 && !validateEmailFormat(email)
  const { data, isFetching } = useQuery({
    queryKey: ['email-availability', settled],
    queryFn: () => UserService.checkEmailAvailability(settled),
    enabled: valid && settled === email,
    staleTime: 30_000,
    retry: false,
  })
  const answer = valid && settled === email ? data : undefined
  return {
    checking: valid && (settled !== email || isFetching),
    available: answer?.available === true,
    takenReason: answer && !answer.available ? answer.reason || 'Email is already in use.' : null,
  }
}
