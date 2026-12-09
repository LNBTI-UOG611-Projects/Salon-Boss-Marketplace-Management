import { canEditProduct, nextProductStatus } from '@bossone/shared';

describe('product lifecycle (Workflow 02)', () => {
  it('follows the happy path: draft -> pending -> active', () => {
    expect(nextProductStatus('DRAFT', 'submit')).toBe('PENDING_APPROVAL');
    expect(nextProductStatus('PENDING_APPROVAL', 'approve')).toBe('ACTIVE');
  });

  it('lets a rejected product be edited and resubmitted', () => {
    expect(nextProductStatus('PENDING_APPROVAL', 'reject')).toBe('REJECTED');
    expect(canEditProduct('REJECTED')).toBe(true);
    expect(nextProductStatus('REJECTED', 'submit')).toBe('PENDING_APPROVAL');
  });

  it('blocks invalid transitions', () => {
    expect(nextProductStatus('DRAFT', 'approve')).toBeNull();
    expect(nextProductStatus('ACTIVE', 'submit')).toBeNull();
    expect(nextProductStatus('DISCONTINUED', 'approve')).toBeNull();
    expect(nextProductStatus('PENDING_APPROVAL', 'discontinue')).toBeNull();
  });

  it('does not allow editing products under review or live', () => {
    expect(canEditProduct('PENDING_APPROVAL')).toBe(false);
    expect(canEditProduct('ACTIVE')).toBe(false);
    expect(canEditProduct('DISCONTINUED')).toBe(false);
  });

  it('archives instead of deleting', () => {
    expect(nextProductStatus('ACTIVE', 'discontinue')).toBe('DISCONTINUED');
  });
});
