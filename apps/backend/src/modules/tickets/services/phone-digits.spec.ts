import { toPhoneDigits, toPhoneSearch } from './phone-digits';

describe('toPhoneDigits', () => {
  it.each([
    ['0812-3456-7890', '081234567890'],
    ['+62 812 3456 7890', '081234567890'],
    ['62-812-3456-7890', '081234567890'],
    ['(0812) 3456.7890', '081234567890'],
    // Only a country code at the start is replaced.
    ['0862 6262', '08626262'],
    ['0812 ext. 5', '08125'],
    ['tidak ada', null],
    ['', null],
  ])('reads %j as %j', (phone, digits) => {
    expect(toPhoneDigits(phone)).toBe(digits);
  });
});

describe('toPhoneSearch', () => {
  it.each([
    ['3456 78', { part: '345678', start: null }],
    ['(0812) 34.56-78', { part: '0812345678', start: null }],
    ['+62 812 3456', { part: '628123456', start: '08123456' }],
    // Could be the country code or the middle of a number.
    ['6278', { part: '6278', start: '078' }],
  ])('looks for %j as %j', (query, search) => {
    expect(toPhoneSearch(query)).toEqual(search);
  });

  it.each(['812', '+62 8', 'W-0001', 'Sari 0812', '++--'])(
    "doesn't take %j as a phone number",
    (query) => {
      expect(toPhoneSearch(query)).toBeNull();
    },
  );
});
