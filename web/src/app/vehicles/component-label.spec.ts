import { componentLabel } from './component-label';

describe('componentLabel', () => {
  it('splits area and detail and keeps tokens with digits upper case', () => {
    expect(componentLabel('ELECTRICAL SYSTEM: 12V/24V/48V BATTERY')).toEqual({
      area: 'Electrical system',
      detail: '12V/24V/48V battery',
    });
  });

  it('returns no detail when there is no colon', () => {
    expect(componentLabel('AIR BAGS')).toEqual({ area: 'Air bags', detail: null });
  });
});
