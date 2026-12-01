import { highlight } from './highlight';

describe('highlight', () => {
  it('marks every occurrence, ignoring case', () => {
    expect(highlight('Light on. light off', ['LIGHT'])).toEqual([
      { text: 'Light', hit: true },
      { text: ' on. ', hit: false },
      { text: 'light', hit: true },
      { text: ' off', hit: false },
    ]);
  });

  it('treats terms as plain text, not regex', () => {
    expect(highlight('Costs $4,000 (ouch)', ['$4,000', '(ouch)']).filter((p) => p.hit).map((p) => p.text)).toEqual([
      '$4,000',
      '(ouch)',
    ]);
  });

  it('returns the text unchanged when there is nothing to highlight', () => {
    expect(highlight('Nothing here', [])).toEqual([{ text: 'Nothing here', hit: false }]);
  });
});
