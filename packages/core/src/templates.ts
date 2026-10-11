import { HomeConfig, type HomeDraft } from './schemas.ts';
import apartment from './templates/apartment.json' with { type: 'json' };
import demo from './templates/demo.json' with { type: 'json' };
import empty from './templates/empty.json' with { type: 'json' };
import house from './templates/house.json' with { type: 'json' };
import studio from './templates/studio.json' with { type: 'json' };

/** The demo apartment is data like any other home; everything that used to be hardcoded reads this. */
export const DEMO_CONFIG = HomeConfig.parse(demo);

export const TEMPLATES: { id: string; label: string; home: HomeDraft }[] = [
  { id: 'studio', label: 'Studio', home: HomeConfig.parse(studio) },
  { id: 'apartment', label: 'Apartment', home: HomeConfig.parse(apartment) },
  { id: 'house', label: 'House with basement', home: HomeConfig.parse(house) },
  { id: 'demo', label: 'Demo apartment', home: DEMO_CONFIG },
  { id: 'empty', label: 'Start empty', home: empty as HomeDraft },
];
