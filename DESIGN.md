# Slotly design system

The interface is an editorial, calm scheduling experience for a healthcare demo. It uses generous white space, quiet clinical green, warm off-white surfaces, and direct appointment language. The calendar is the central visual object. The design references the restraint and finish requested by the user without copying another product's icons, pages, or branding.

## Tokens

| Token | Value | Use |
| --- | --- | --- |
| `--paper` | `#f8f9f7` | Primary canvas |
| `--white` | `#ffffff` | Forms and booking surfaces |
| `--ink` | `#182b34` | Main text |
| `--muted` | `#61727a` | Secondary text |
| `--green` | `#47796d` | Brand detail |
| `--green-dark` | `#315c53` | Primary actions |
| `--line` | `#e3e9e6` | Subtle separators |

The display face is Newsreader; the interface face is DM Sans. Heading weight stays light while controls use stronger weight. Prices and times remain readable at small sizes. Shape is restrained: rounded controls and 12–20px panels, no decorative glass effects.

## Surfaces

- Home: one decisive headline and a calendar preview; all preview details are explicitly illustrative.
- Provider directory: searchable, compact results with name, specialty, and city.
- Provider detail: service facts and real slots beside the booking action.
- Account: forms and dashboards prioritise task completion, visible labels, errors beside the action, and useful empty states.

## Interaction

Primary buttons carry a subtle lift. Selected appointment times change both border and fill. Keyboard focus is visible. Motion respects reduced-motion settings. At phone widths, navigation becomes a disclosure and the booking panel moves below the provider detail.
