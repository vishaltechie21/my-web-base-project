/** Rates and amounts are taken out on the server, so nobody can read them by looking behind the screen. */

/** `user_id` is the login a worker is paid through. */
const MONEY_KEYS = new Set(['rate', 'value', 'total_amount', 'stock_value', 'pay_amount', 'day_rate', 'user_id', 'bill', 'against', 'billed']);

/** Leaves out every rate and amount, for people who may see stock but not its cost. */
function withoutMoney<T>(value: T): T {
  if (Array.isArray(value)) return value.map(withoutMoney) as T;
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).filter(([key]) => !MONEY_KEYS.has(key)).map(([key, entry]) => [key, withoutMoney(entry)])
  ) as T;
}

/**
 * The answer as this person may see it. Both are waited for together: a save that is
 * refused while the permission is still being looked up would otherwise be reported
 * as an unhandled rejection, which stops a Node process that does not listen for them.
 */
export async function answerFor<T>(result: Promise<T>, maySeeMoney: Promise<boolean> | boolean): Promise<T> {
  const [answer, seesMoney] = await Promise.all([result, maySeeMoney]);
  return seesMoney ? answer : withoutMoney(answer);
}
