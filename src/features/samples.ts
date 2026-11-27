export interface Sample {
  file: string;
  label: string;
}

/** Fictional letters in public/samples. Judges can try the app without using their own data. */
export const SAMPLES: Sample[] = [
  { file: 'L1_auslaenderbehoerde.txt', label: 'Residence permit office' },
  { file: 'L2_krankenkasse_bescheid.txt', label: 'Health insurance notice' },
  { file: 'L3_rundfunkbeitrag_erinnerung.txt', label: 'Broadcasting fee reminder' },
  { file: 'L4_hochschule_rueckmeldung.txt', label: 'University re-registration' },
  { file: 'L5_vermieter_nebenkosten.txt', label: 'Landlord utility bill' },
];

export async function loadSample(file: string): Promise<string> {
  const response = await fetch(`${import.meta.env.BASE_URL}samples/${file}`);
  if (!response.ok) throw new Error(`Could not load the sample letter (${response.status}).`);
  return (await response.text()).replace(/\r\n/g, '\n');
}
