import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NoReplyError } from '@core/http/fetchWithRetry';
import { dropWaiting, keepForLater, readOutbox, sendWaiting, subscribeOutbox, tryWaitingAgain } from './factoryOutbox';

const entry = (id: string) => ({ id, label: `Entry ${id}`, body: { request_key: id } });
const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
});
vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} });

describe('entries that wait for the internet', () => {
  beforeEach(() => store.clear());

  it('keeps them for the person who made them, each once', () => {
    keepForLater('asha', entry('1'));
    keepForLater('asha', entry('1'));
    keepForLater('asha', entry('2'));
    expect(readOutbox('asha').map(({ id }) => id)).toEqual(['1', '2']);
    expect(readOutbox('ravi')).toEqual([]);
    expect(readOutbox('asha')).toBe(readOutbox('asha'));
  });

  it('sends the oldest first and forgets what is saved', async () => {
    ['1', '2'].forEach((id) => keepForLater('asha', entry(id)));
    const sent: object[] = [];
    expect(await sendWaiting('asha', async (body) => sent.push(body))).toBe(2);
    expect(sent).toEqual([{ request_key: '1' }, { request_key: '2' }]);
    expect(store.size).toBe(0);
  });

  it('stops while there is still no internet, and loses nothing', async () => {
    ['1', '2'].forEach((id) => keepForLater('asha', entry(id)));
    const send = vi.fn().mockRejectedValue(new NoReplyError('no reply'));
    expect(await sendWaiting('asha', send)).toBe(0);
    expect(send).toHaveBeenCalledTimes(1);
    expect(readOutbox('asha')).toHaveLength(2);
  });

  it('keeps a refused entry with the reason, and sends the others', async () => {
    ['1', '2'].forEach((id) => keepForLater('asha', entry(id)));
    const send = async (body: object) => {
      if ('request_key' in body && body.request_key === '1') throw new Error('WO-1 is closed');
    };
    expect(await sendWaiting('asha', send)).toBe(1);
    expect(readOutbox('asha')).toEqual([{ ...entry('1'), problem: 'WO-1 is closed' }]);
    // It is not sent again until a person asks for it.
    expect(await sendWaiting('asha', async () => undefined)).toBe(0);
    tryWaitingAgain('asha', '1');
    expect(await sendWaiting('asha', async () => undefined)).toBe(1);
  });

  it('never sends the same entry twice at once, and tells the screen', async () => {
    const onChange = vi.fn();
    const stop = subscribeOutbox(onChange);
    keepForLater('asha', entry('1'));
    const send = vi.fn(() => new Promise((done) => setTimeout(done, 5)));
    expect(await Promise.all([sendWaiting('asha', send), sendWaiting('asha', send)])).toEqual([1, 0]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledTimes(2);
    stop();
    keepForLater('asha', entry('2'));
    dropWaiting('asha', '2');
    expect(onChange).toHaveBeenCalledTimes(2);
  });
});
