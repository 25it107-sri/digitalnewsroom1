import { beforeEach, describe, expect, it, vi } from 'vitest';

const storyLock = vi.hoisted(() => ({
  deleteMany: vi.fn(),
  findUnique: vi.fn(),
  updateMany: vi.fn(),
}));

vi.mock('../src/lib/prisma', () => ({ prisma: { storyLock } }));

import { heartbeat } from '../src/services/locks';

describe('lock heartbeat', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storyLock.deleteMany.mockResolvedValue({ count: 0 });
  });

  it('does not reacquire a lock that has been released', async () => {
    storyLock.findUnique.mockResolvedValue(null);

    await expect(heartbeat('story-1', 'user-1')).resolves.toBeNull();
    expect(storyLock.updateMany).not.toHaveBeenCalled();
  });

  it('renews a lock only while its current owner still holds it', async () => {
    const lock = { storyId: 'story-1', heldById: 'user-1' };
    storyLock.findUnique.mockResolvedValueOnce(lock).mockResolvedValueOnce(lock);
    storyLock.updateMany.mockResolvedValue({ count: 1 });

    await expect(heartbeat('story-1', 'user-1')).resolves.toBe(lock);
    expect(storyLock.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { storyId: 'story-1', heldById: 'user-1' } }),
    );
  });
});
