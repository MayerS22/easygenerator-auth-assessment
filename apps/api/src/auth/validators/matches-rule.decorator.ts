import { ValidateBy, ValidationOptions } from 'class-validator';

/**
 * Like class-validator's @Matches, but with a unique constraint name.
 * Several @Matches on one property share the "matches" key, so only one of
 * their messages would survive; this keeps every failing rule visible.
 */
export function MatchesRule(
  name: string,
  pattern: RegExp,
  message: string,
  options?: ValidationOptions,
): PropertyDecorator {
  return ValidateBy(
    {
      name,
      validator: {
        validate: (value: unknown) => typeof value === 'string' && pattern.test(value),
        defaultMessage: () => message,
      },
    },
    options,
  );
}
