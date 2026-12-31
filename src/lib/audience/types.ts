export type AudienceOptions = {
  /**
   * How many days the page views are kept. A period is compared with the one before only when
   * both are kept: a period of at most half these days.
   * @default 180
   */
  retention?: number;
  /**
   * The IANA time zone the days and hours are counted in, `'Europe/Paris'`. A zone that does not
   * exist stops the config with a `RangeError`.
   * @default the server's time zone
   */
  timeZone?: string;
  /**
   * The Audience card of the panel dashboard, top left. `false` leaves it out; the Audience page
   * stays.
   * @default true
   */
  widget?: boolean;
};
