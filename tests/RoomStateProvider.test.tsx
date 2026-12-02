// @vitest-environment jsdom
/**
 * RoomStateProvider.test.tsx — the physical rules of the room.
 *  - storing a reel takes it off the drive; loading takes it off the rack
 *    (a reel is never in two places);
 *  - reels can be deleted;
 *  - reels survive a reload (persisted), and bad stored data is ignored.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import {
  REELS_KEY,
  RoomStateProvider,
  deserializeReels,
  serializeReels,
  useRoomState,
} from '../src/components/RoomStateProvider.js';

const wrapper = ({ children }: { children: ReactNode }) => <RoomStateProvider>{children}</RoomStateProvider>;

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

function windAndStore(result: { current: ReturnType<typeof useRoomState> }, message: string) {
  act(() => result.current.loadDeck({ id: message, message }));
  act(() => {
    result.current.windToTape();
  });
  act(() => {
    result.current.storeReel();
  });
}

describe('room state', () => {
  it('storing a reel empties the drive and puts the reel on the rack', () => {
    const { result } = renderHook(() => useRoomState(), { wrapper });
    windAndStore(result, 'HELLO');
    expect(result.current.tape).toBeNull();
    expect(result.current.loadedDeck).toBeNull();
    expect(result.current.reels.map((r) => r.message)).toEqual(['HELLO']);
  });

  it('loading a reel takes it off the rack and mounts it on the drive', () => {
    const { result } = renderHook(() => useRoomState(), { wrapper });
    windAndStore(result, 'HELLO');
    const id = result.current.reels[0]!.id;
    act(() => result.current.loadReel(id));
    expect(result.current.reels).toHaveLength(0);
    expect(result.current.tape?.message).toBe('HELLO');
    expect(result.current.memory).toBe('HELLO');
  });

  it('deletes a reel', () => {
    const { result } = renderHook(() => useRoomState(), { wrapper });
    windAndStore(result, 'ONE');
    windAndStore(result, 'TWO');
    const id = result.current.reels.find((r) => r.message === 'ONE')!.id;
    act(() => result.current.deleteReel(id));
    expect(result.current.reels.map((r) => r.message)).toEqual(['TWO']);
  });

  it('keeps reels after a reload', () => {
    const first = renderHook(() => useRoomState(), { wrapper });
    windAndStore(first.result, 'SAVED');
    first.unmount();
    const second = renderHook(() => useRoomState(), { wrapper });
    expect(second.result.current.reels.map((r) => r.message)).toEqual(['SAVED']);
    expect(localStorage.getItem(REELS_KEY)).toContain('SAVED');
  });

  it('ignores malformed stored reels instead of crashing', () => {
    expect(deserializeReels('not json')).toEqual([]);
    expect(deserializeReels('[{"id":1},{"id":"a","message":"OK","created":1}]').map((r) => r.message)).toEqual(['OK']);
    const round = deserializeReels(serializeReels(deserializeReels('[{"id":"a","message":"HI","created":5}]')));
    expect(round[0]).toMatchObject({ id: 'a', message: 'HI', created: 5 });
  });
});
