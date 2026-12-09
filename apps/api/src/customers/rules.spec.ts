import {
  canPlaceOrders,
  canReview,
  canSubmitForReview,
  isValidDistrict,
  maskNic,
  normalizeNic,
  normalizeSriLankanPhone,
  orderBlockReason,
} from '@bossone/shared';
import { documentPath, generateOtp, hashOtp, lockedSalonFields, otpMatches, pathBelongsTo } from './rules';

describe('NIC numbers', () => {
  it('accepts new 12-digit and old 9-digit + V/X formats', () => {
    expect(normalizeNic('199012345678')).toBe('199012345678');
    expect(normalizeNic('901234567v')).toBe('901234567V');
    expect(normalizeNic(' 90123 4567X ')).toBe('901234567X');
  });

  it('rejects wrong lengths and impossible birth days', () => {
    expect(normalizeNic('12345')).toBeNull();
    expect(normalizeNic('901234567')).toBeNull();
    expect(normalizeNic('199099912345')).toBeNull(); // day 999
    expect(normalizeNic('199040012345')).toBeNull(); // day 400 (between 366 and 501)
  });

  it('masks the NIC for customers', () => {
    expect(maskNic('199012345678')).toBe('1990••••••78');
    expect(maskNic(null)).toBeNull();
  });
});

describe('Sri Lankan phone numbers', () => {
  it('normalizes common formats to +94', () => {
    expect(normalizeSriLankanPhone('0771234567')).toBe('+94771234567');
    expect(normalizeSriLankanPhone('077 123 4567')).toBe('+94771234567');
    expect(normalizeSriLankanPhone('+94771234567')).toBe('+94771234567');
    expect(normalizeSriLankanPhone('0094112345678')).toBe('+94112345678');
  });

  it('rejects other numbers', () => {
    expect(normalizeSriLankanPhone('12345')).toBeNull();
    expect(normalizeSriLankanPhone('+447700900123')).toBeNull();
  });
});

describe('districts', () => {
  it('checks the district is in the province', () => {
    expect(isValidDistrict('Western', 'Colombo')).toBe(true);
    expect(isValidDistrict('Central', 'Colombo')).toBe(false);
    expect(isValidDistrict('Nowhere', 'Colombo')).toBe(false);
  });
});

describe('ordering eligibility (Workflow 01)', () => {
  it('allows ordering while pending review or verified', () => {
    expect(canPlaceOrders('PENDING_REVIEW', 'PENDING_REVIEW')).toBe(true);
    expect(canPlaceOrders('VERIFIED', 'PENDING_REVIEW')).toBe(true);
    expect(canPlaceOrders('VERIFIED', 'VERIFIED')).toBe(true);
  });

  it('blocks ordering during clarification, after rejection or before submission', () => {
    expect(canPlaceOrders('CLARIFICATION_REQUIRED', 'VERIFIED')).toBe(false);
    expect(canPlaceOrders('VERIFIED', 'CLARIFICATION_REQUIRED')).toBe(false);
    expect(canPlaceOrders('REJECTED', 'VERIFIED')).toBe(false);
    expect(canPlaceOrders('NOT_SUBMITTED', 'VERIFIED')).toBe(false);
  });

  it('explains why ordering is blocked', () => {
    expect(orderBlockReason('VERIFIED', 'VERIFIED')).toBeNull();
    expect(orderBlockReason('CLARIFICATION_REQUIRED', 'VERIFIED')).toBe(
      'Your identity verification needs clarification.',
    );
  });
});

describe('verification status rules', () => {
  it('lets customers submit only before review or when clarification is requested', () => {
    expect(canSubmitForReview('NOT_SUBMITTED')).toBe(true);
    expect(canSubmitForReview('CLARIFICATION_REQUIRED')).toBe(true);
    expect(canSubmitForReview('PENDING_REVIEW')).toBe(false);
    expect(canSubmitForReview('VERIFIED')).toBe(false);
    expect(canSubmitForReview('REJECTED')).toBe(false);
  });

  it('lets staff review only pending submissions', () => {
    expect(canReview('PENDING_REVIEW')).toBe(true);
    expect(canReview('VERIFIED')).toBe(false);
  });
});

describe('salon editing', () => {
  it('allows every field before submission and during clarification', () => {
    expect(lockedSalonFields('NOT_SUBMITTED', { tradeName: 'x', street: 'y' })).toEqual([]);
    expect(lockedSalonFields('CLARIFICATION_REQUIRED', { tradeName: 'x' })).toEqual([]);
  });

  it('locks verified details but not contact details after submission', () => {
    expect(lockedSalonFields('VERIFIED', { tradeName: 'x', phone: '0771234567' })).toEqual(['tradeName']);
    expect(lockedSalonFields('PENDING_REVIEW', { phone: '0771234567', forkliftAccess: true })).toEqual([]);
  });
});

describe('document storage paths', () => {
  const user = '11111111-1111-1111-1111-111111111111';
  const salon = '22222222-2222-2222-2222-222222222222';

  it('puts files under the owner and salon folder', () => {
    expect(documentPath(user, null, 'NIC_FRONT', 'image/jpeg', 'abc')).toBe(`${user}/identity/nic_front-abc.jpg`);
    expect(documentPath(user, salon, 'SALON_PHOTO', 'image/png', 'abc')).toBe(`${user}/${salon}/salon_photo-abc.png`);
  });

  it('rejects another user\'s files and path tricks', () => {
    expect(pathBelongsTo(`${user}/identity/nic_front-abc.jpg`, user, null)).toBe(true);
    expect(pathBelongsTo(`${user}/identity/nic_front-abc.jpg`, user, salon)).toBe(false);
    expect(pathBelongsTo(`other/identity/nic_front-abc.jpg`, user, null)).toBe(false);
    expect(pathBelongsTo(`${user}/identity/../../other/x.jpg`, user, null)).toBe(false);
  });
});

describe('phone OTP', () => {
  it('generates 6-digit codes', () => {
    for (let i = 0; i < 50; i++) expect(/^[0-9]{6}$/.test(generateOtp())).toBe(true);
  });

  it('only matches the same code, user and phone', () => {
    const hash = hashOtp('123456', 'user-1', '+94771234567');
    expect(otpMatches('123456', 'user-1', '+94771234567', hash)).toBe(true);
    expect(otpMatches('654321', 'user-1', '+94771234567', hash)).toBe(false);
    expect(otpMatches('123456', 'user-2', '+94771234567', hash)).toBe(false);
    expect(otpMatches('123456', 'user-1', '+94770000000', hash)).toBe(false);
  });
});
