import { PASSWORD_RULES } from './schemas';

/** Live feedback for each password rule as the user types. */
export function PasswordChecklist({ password }: { password: string }) {
  return (
    <ul
      className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2"
      aria-label="Password requirements"
    >
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(password);
        return (
          <li
            key={rule.id}
            className={`flex items-center gap-1.5 text-xs transition-colors ${
              met ? 'text-brand-700' : 'text-slate-500'
            }`}
          >
            <span
              aria-hidden="true"
              className={`grid size-4 place-items-center rounded-full ${
                met ? 'bg-brand-600 text-white' : 'border border-slate-300'
              }`}
            >
              {met && (
                <svg viewBox="0 0 12 12" className="size-2.5 fill-none stroke-current stroke-2">
                  <path d="m2.5 6.5 2.5 2.5 4.5-5" />
                </svg>
              )}
            </span>
            {rule.label}
            <span className="sr-only">{met ? '(met)' : '(not met)'}</span>
          </li>
        );
      })}
    </ul>
  );
}
