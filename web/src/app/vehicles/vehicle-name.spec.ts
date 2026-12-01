import { vehicleName } from './vehicle-name';

describe('vehicleName', () => {
  it('title-cases words but keeps acronyms and model codes', () => {
    expect(vehicleName('GRAND CHEROKEE')).toBe('Grand Cherokee');
    expect(vehicleName('CR-V')).toBe('CR-V');
    expect(vehicleName('BMW')).toBe('BMW');
    expect(vehicleName('SILVERADO 1500')).toBe('Silverado 1500');
    expect(vehicleName('MODEL 3')).toBe('Model 3');
  });
});
