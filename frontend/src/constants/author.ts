export interface AuthorLink {
  label: string;
  url: string;
}

export interface AuthorProfile {
  name: string;
  bio: string;
  funFact: string;
  smallNote: string;
  liberapayUrl: string;
  liberapayLabel: string;
  links: AuthorLink[];
}

/**
 * VIZITKA AUTORA A PODPORA ("O mně" v Nastavení aplikace)
 *
 * NÁVOD K ÚPRAVĚ:
 * 1. `name`: Vaše přezdívka nebo jméno (text mezi apostrofy '').
 * 2. `bio`: Krátký popis projektu a proč ho tvoříte.
 * 3. `funFact`: Krátká zajímavost o vás (pokud necháte prázdné '', nezobrazí se).
 * 4. `smallNote`: Drobný podpis malým písmem dole (pokud necháte prázdné '', nezobrazí se).
 * 5. `liberapayUrl`: Adresa vašeho profilu na Liberapay (pokud necháte '', tlačítko zmizí).
 * 6. `links`: Seznam dalších tlačítek s odkazy (vaše osobní stránka, GitHub apod.).
 *    Pro přidání dalšího odkazu zkopírujte blok `{ label: '...', url: '...' },` na nový řádek.
 */
export const AUTHOR_PROFILE: AuthorProfile = {
  name: 'jhej106',
  bio: 'Jsem student Smíchovské střední a ajťák tělem a duší. Cenový Kompas jsem udělal ve volném čase, protože mě nebavilo se koukat do několika různých letáků a hledat slevy.',
  funFact: '',
  smallNote: 'sáblo forever ♡',
  liberapayUrl: 'https://liberapay.com/jhej106',
  liberapayLabel: 'Podpořte mě na Liberapay',
  links: [
    {
      label: 'Moje stránka',
      // TODO: Nahraďte svou skutečnou adresou webu
      url: 'https://VASE_STRANKA.cz',
    },
    {
      label: 'GitHub projektu',
      url: 'https://github.com/jhej106/cenovy-kompas',
    },
  ],
};
