// Everything in kaeji that comes from someone else, for Settings, Sources (features/settings/sources.js). Add to it when a new one is used.
// SG FoodID's licence asks for a notice that is easy to see, says when the data was fetched and links to its terms, and nothing that
// suggests HPB endorses kaeji. This is HPB's own example, so keep its words. When the food list is built again, change the date.
import { CREDIT as EXERCISES } from './exercises.js';
import { CREDIT as BODY } from './figure.js';

export const FOOD_DATE = '19 Dec 2026';
const TABLES_DATE = '1 Jan 2027'; // the US, Australian and UK tables (scripts/build-food-sources.mjs)

// [group, [[what it is, what kaeji uses it for, where it is from, [[link name, link]]]]]
export const SOURCES = [
  ['Food', [
    ['Singapore Food Insights Database (SG FoodID)', 'The food list, with its calories, protein, carbs and fat.',
      `Contains information from Singapore Food Insights Database (SG FoodID) accessed on ${FOOD_DATE} from Health Promotion Board which is made available under the terms found at https://pphtpc.hpb.gov.sg/web/sgfoodid. The information contained within this dataset is provided on an “as-is” basis. The data, including but not limited to nutritional information, is subject to inherent limitations. No warranty or representation is made as to the accuracy or completeness of the data contained herein. Kaeji is not endorsed by or connected to the Health Promotion Board.`,
      [['SG FoodID', 'https://pphtpc.hpb.gov.sg/web/sgfoodid'], ['Terms of use', 'https://go.gov.sg/termsofuse-hpbsgfoodid']]],
    ['FoodData Central', 'More foods in the search, marked US.', `U.S. Department of Agriculture, Agricultural Research Service. FoodData Central, 2019. Foundation Foods, SR Legacy and FNDDS, downloaded on ${TABLES_DATE}.`,
      [['FoodData Central', 'https://fdc.nal.usda.gov/']]],
    ['Australian Food Composition Database, Release 3', 'More foods in the search, marked Australia.', `© Food Standards Australia New Zealand, licensed under CC BY 4.0. Downloaded on ${TABLES_DATE}. Energy is changed from kJ to kcal and numbers are rounded. Food Standards Australia New Zealand does not endorse kaeji.`,
      [['Database', 'https://www.foodstandards.gov.au/data-files'], ['Licence', 'https://creativecommons.org/licenses/by/4.0/']]],
    ['McCance and Widdowson’s Composition of Foods Integrated Dataset 2021', 'More foods in the search, marked UK.', `Contains public sector information licensed under the Open Government Licence v3.0. From Public Health England, downloaded on ${TABLES_DATE}.`,
      [['Dataset', 'https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid'], ['Licence', 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/']]],
    ['Open Food Facts', 'Packaged foods in the search.', 'Contains data from Open Food Facts, available under the Open Database License. Checked and shortened by kaeji: products with missing or unlikely numbers are left out. Data of 28 Dec 2026.',
      [['Open Food Facts', 'https://openfoodfacts.org'], ['Licence', 'https://opendatacommons.org/licenses/odbl/1-0/'], ['How it was cleaned', 'https://kaeji.vercel.app/open-food-facts.html']]],
  ]],
  ['Body fat', [
    ['US Navy formula', 'Body fat from a tape measure.', 'Hodgdon and Beckett, Naval Health Research Center, 1984. The imperial form is from US Department of Defense Instruction 1308.3.',
      [['Report on men', 'https://apps.dtic.mil/sti/pdfs/ADA143890.pdf'], ['Report on women', 'https://apps.dtic.mil/sti/pdfs/ADA146456.pdf']]],
    ['Body-fat categories', 'Essential, athletic, fitness, average and above average.', 'American Council on Exercise (ACE).',
      [['ACE', 'https://www.acefitness.org/resources/everyone/tools-calculators/percent-body-fat-calculator/']]],
    ['FFMI', 'Lean mass for your height.', 'Kouri and others, Clinical Journal of Sport Medicine, 1995.', [['Study', 'https://doi.org/10.1097/00042752-199510000-00003']]],
  ]],
  ['Calorie and protein goals', [
    ['Mifflin-St Jeor', 'What you burn at rest.', 'Mifflin, St Jeor and others, American Journal of Clinical Nutrition, 1990.', [['Study', 'https://doi.org/10.1093/ajcn/51.2.241']]],
    ['Katch-McArdle', 'What you burn at rest, from lean mass.', 'McArdle, Katch and Katch, Exercise Physiology.', []],
    ['7,700 kcal per kg', 'Turns a weekly weight goal into calories a day.', 'Wishnofsky, American Journal of Clinical Nutrition, 1958. About 3,500 kcal per pound.', [['Study', 'https://doi.org/10.1093/ajcn/6.5.542']]],
    ['1.6 g of protein per kg', 'The common protein goal in Settings.', 'Morton and others, British Journal of Sports Medicine, 2018.', [['Study', 'https://pubmed.ncbi.nlm.nih.gov/28698222/']]],
  ]],
  ['Training', [
    ['Estimated 1 rep max', 'What you could lift once.', 'Epley, Boyd Epley Workout, 1985.', []],
    ['Exercise list', 'Names, equipment and muscles.', EXERCISES, [['Exercises Dataset', 'https://github.com/hasaneyldrm/exercises-dataset']]],
    ['Finer muscles', 'Which exercises train the hip flexors, serratus, brachioradialis and neck.', 'Andersson and others, 1997. Conley and others, 1997. Ludewig and others, 2004. Calatayud and others, 2014. Coratella and others, 2023. Where no study was found, kaeji goes by how the exercise moves.',
      [['Hip flexors', 'https://doi.org/10.1007/s004210050135'], ['Neck', 'https://doi.org/10.1007/s004210050186'], ['Push-up plus', 'https://doi.org/10.1177/0363546503258911'], ['Push-ups', 'https://doi.org/10.3810/psm.2014.11.2097'], ['Curls', 'https://doi.org/10.3390/sports11030064']]],
    ['Body figure', 'The front and back that show your muscles.', BODY, [['BodyParts3D', 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html'], ['Licence', 'https://creativecommons.org/licenses/by/4.0/']]],
  ]],
];
