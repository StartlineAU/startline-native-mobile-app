import { nativeIntentPath } from '@/lib/deep-links';

describe('nativeIntentPath', () => {
  it('opens the native registration screen from a web registration link', () => {
    expect(nativeIntentPath('/events/sydney-harbour-10k/register')).toBe(
      '/register/sydney-harbour-10k',
    );
  });

  it('keeps the registration query and hash', () => {
    expect(nativeIntentPath('/events/sydney-harbour-10k/register?rsvp=1#top')).toBe(
      '/register/sydney-harbour-10k?rsvp=1#top',
    );
  });

  it('sends a completed web registration to the activity tab', () => {
    expect(
      nativeIntentPath('/events/sydney-harbour-10k/register/confirmation'),
    ).toBe('/activity');
  });

  it('carries the check-in short code into the native screen', () => {
    expect(nativeIntentPath('/checkin/event-1/abc123')).toBe(
      '/checkin/event-1?shortCode=abc123',
    );
  });

  it('keeps an existing registration query on a check-in link', () => {
    expect(nativeIntentPath('/checkin/event-1/abc123?registration=reg-1')).toBe(
      '/checkin/event-1?registration=reg-1&shortCode=abc123',
    );
  });

  it('accepts absolute links on the apex and www hosts', () => {
    expect(
      nativeIntentPath('https://startlineau.com/events/event-1/register'),
    ).toBe('/register/event-1');
    expect(
      nativeIntentPath('https://www.startlineau.com/checkin/event-1/abc123'),
    ).toBe('/checkin/event-1?shortCode=abc123');
  });

  it('leaves paths the app already models alone', () => {
    expect(nativeIntentPath('/events/event-1')).toBeNull();
    expect(nativeIntentPath('/activity')).toBeNull();
    expect(nativeIntentPath('/checkin/event-1')).toBeNull();
    expect(nativeIntentPath('/organiser/dashboard')).toBeNull();
  });

  it('leaves custom-scheme callbacks to Expo Router', () => {
    expect(nativeIntentPath('com.startlineau.app://auth/callback')).toBeNull();
  });

  it('ignores other hosts and malformed values', () => {
    expect(nativeIntentPath('https://example.com/events/event-1/register')).toBeNull();
    expect(nativeIntentPath('//example.com/events/event-1/register')).toBeNull();
    expect(nativeIntentPath('not a path')).toBeNull();
    expect(nativeIntentPath('/events//register')).toBeNull();
  });
});
