/** Fill {placeholders} in a message: fill("{n} de {total}", { n: 1, total: 3 }). Safe on the client. */
export const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
