import React, {useState, type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import Layout from '@theme/Layout';

import {GoosePanel, PlaceIcon, RaceScene, TownScene, type GooseStage, type PlaceId} from './_art';
import styles from './index.module.css';

const ENGINE_URL = 'https://github.com/The-Running-Dev/SubZeroDev.GameEngine';

function Hero(): ReactNode {
  return (
    <header className={styles.hero}>
      <div className={styles.heroText}>
        <h1>Goose in the Bus Lane</h1>
        <p className={styles.lead}>
          A satirical life simulator about money, work, housing and paperwork. You have three hundred and fifty
          dollars, a cheap rented room and fifty-two weeks to become a stable adult.
        </p>
        <p className={styles.lineage}>
          A modern descendant of <cite>Jones in the Fast Lane</cite> (1990). In development; there is
          nothing to play yet.
        </p>
        <div className={styles.actions}>
          <Link className={styles.primary} to="/docs/games/vision">Read the vision</Link>
          <a className={styles.secondary} href="#week">See how a week works</a>
        </div>
      </div>
      <TownScene className={styles.town} />
    </header>
  );
}

type Block = {label: string; units: number; kind: 'travel' | 'work' | 'study' | 'free'};

const WEEKS: {name: string; blocks: Block[]; note: string}[] = [
  {
    name: 'A full-time entry job',
    blocks: [
      {label: 'Travel', units: 1, kind: 'travel'},
      {label: 'Work', units: 10, kind: 'work'},
      {label: 'Home', units: 1, kind: 'travel'},
      {label: 'Yours', units: 2, kind: 'free'},
    ],
    note: 'Two units left. Enough to eat and rest, not enough to study.',
  },
  {
    name: 'Part-time work and a certificate',
    blocks: [
      {label: 'Travel', units: 1, kind: 'travel'},
      {label: 'Work', units: 5, kind: 'work'},
      {label: 'Home', units: 1, kind: 'travel'},
      {label: 'Travel', units: 2, kind: 'travel'},
      {label: 'Class', units: 3, kind: 'study'},
      {label: 'Home', units: 2, kind: 'travel'},
    ],
    note: 'It fits exactly. Nothing is left over for a single surprise.',
  },
];

const NEEDS = [
  ['Health', 'Slow to lose, slower to get back.'],
  ['Energy', 'Spent by work, restored by rest.'],
  ['Happiness', 'You need 60 of it to win.'],
  ['Stress', 'The one you want less of.'],
  ['Satiety', 'Groceries. Every week. Forever.'],
];

function Week(): ReactNode {
  return (
    <section className={styles.paper} id="week">
      <div className={styles.wrap}>
        <div className={styles.intro}>
          <h2>Every week is fourteen half&#8209;days, and you will run out</h2>
          <p>
            Plan the week, end it, and find out what happened. Work, study, shopping, rest and simply
            crossing town all draw on the same fourteen units of time.
          </p>
        </div>
        <div className={styles.weeks}>
          {WEEKS.map((week) => (
            <div key={week.name} className={styles.week}>
              <h3>{week.name}</h3>
              <ol className={styles.strip}>
                {week.blocks.map((block, i) => (
                  <li key={i} className={styles[block.kind]} style={{flexGrow: block.units, flexBasis: 0}}>
                    <span className={styles.units}>{block.units}</span>
                    <span className={styles.blockLabel}>{block.label}</span>
                  </li>
                ))}
              </ol>
              <p>{week.note}</p>
            </div>
          ))}
        </div>
        <dl className={styles.needs}>
          {NEEDS.map(([name, text]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

type Place = {name: string; cost: number; x: number; y: number; to: PlaceId[]; does: string; note: string};

/** docs/docs/games/03-game-design.md, section 16.2. x and y are percentages of the board. */
const PLACES: Record<PlaceId, Place> = {
  home: {
    name: 'Home', cost: 1, x: 47, y: 48, to: ['market', 'jobs', 'park', 'work'],
    does: 'Rest, eat, study, socialise',
    note: 'You are already here. The heating doesn\'t technically work, but the apartment believes in itself.',
  },
  work: {
    name: 'Workplace', cost: 1, x: 13, y: 48, to: ['home', 'market', 'park'],
    does: 'Work, work overtime, negotiate',
    note: 'Ten units a week for a full-time entry job.',
  },
  market: {
    name: 'Market', cost: 1, x: 29, y: 14, to: ['home', 'work', 'bank'],
    does: 'Buy, sell',
    note: 'You start with one week of food. This is where the second one comes from.',
  },
  bank: {
    name: 'Bank', cost: 1, x: 63, y: 14, to: ['market', 'jobs'],
    does: 'Deposit, withdraw, repay, borrow',
    note: 'The goal is a reserve of $2,000. You have $350.',
  },
  jobs: {
    name: 'Employment Office', cost: 1, x: 85, y: 34, to: ['home', 'bank', 'forms'],
    does: 'Search for work, apply for a job',
    note: 'You begin with no job, so you will be seeing a lot of it.',
  },
  forms: {
    name: 'Department of Forms', cost: 2, x: 85, y: 73, to: ['jobs', 'college'],
    does: 'Bureaucratic events',
    note: 'The only place that costs two units just to enter. You have to genuinely want that form.',
  },
  college: {
    name: 'Community College', cost: 1, x: 58, y: 86, to: ['park', 'forms'],
    does: 'Attend class, enrol',
    note: 'The way out of entry-level work, if you can find the hours.',
  },
  park: {
    name: 'Recreation Area', cost: 1, x: 27, y: 84, to: ['home', 'work', 'college'],
    does: 'Exercise, socialise',
    note: 'Pleasant. Also the shortest way to the college.',
  },
};

const PLACE_IDS = Object.keys(PLACES) as PlaceId[];

const ROADS: [PlaceId, PlaceId][] = PLACE_IDS.flatMap((from) =>
  PLACES[from].to.filter((to) => PLACE_IDS.indexOf(from) < PLACE_IDS.indexOf(to)).map((to): [PlaceId, PlaceId] => [from, to]),
);

/** Cheapest route from Home. Each hop is priced by the place it enters. */
function routeFromHome(target: PlaceId): {path: PlaceId[]; cost: number} {
  const best: Partial<Record<PlaceId, {path: PlaceId[]; cost: number}>> = {home: {path: ['home'], cost: 0}};
  const queue: PlaceId[] = ['home'];
  while (queue.length > 0) {
    const at = queue.shift()!;
    const here = best[at]!;
    for (const next of PLACES[at].to) {
      const cost = here.cost + PLACES[next].cost;
      if (best[next] === undefined || cost < best[next]!.cost) {
        best[next] = {path: [...here.path, next], cost};
        queue.push(next);
      }
    }
  }
  return best[target]!;
}

function Town(): ReactNode {
  const [selected, setSelected] = useState<PlaceId>('forms');
  const place = PLACES[selected];
  const {path, cost} = routeFromHome(selected);
  const onRoute = (a: PlaceId, b: PlaceId): boolean =>
    path.some((id, i) => (id === a && path[i + 1] === b) || (id === b && path[i + 1] === a));
  const via = path.slice(1, -1).map((id) => PLACES[id].name);

  return (
    <section className={styles.grass}>
      <div className={styles.wrap}>
        <div className={styles.intro}>
          <h2>Eight places, and time is the fare</h2>
          <p>Every trip costs part of the week. Pick a destination to see what it takes to get there from Home.</p>
        </div>
        <div className={styles.town2}>
          <div className={styles.board}>
            <svg className={styles.roads} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              {['roadBase', 'roadLine'].map((layer) =>
                ROADS.map(([a, b]) => (
                  <line
                    key={`${layer}-${a}-${b}`}
                    className={styles[layer]}
                    x1={PLACES[a].x} y1={PLACES[a].y} x2={PLACES[b].x} y2={PLACES[b].y}
                  />
                )),
              )}
              {ROADS.filter(([a, b]) => onRoute(a, b)).map(([a, b]) => (
                <line
                  key={`on-${a}-${b}`}
                  className={styles.roadOn}
                  x1={PLACES[a].x} y1={PLACES[a].y} x2={PLACES[b].x} y2={PLACES[b].y}
                />
              ))}
            </svg>
            {PLACE_IDS.map((id) => (
              <button
                key={id}
                type="button"
                className={styles.place}
                style={{left: `${PLACES[id].x}%`, top: `${PLACES[id].y}%`}}
                aria-pressed={id === selected}
                onClick={() => setSelected(id)}>
                <PlaceIcon id={id} />
                <span>{PLACES[id].name}</span>
              </button>
            ))}
          </div>
          <div className={styles.trip} aria-live="polite">
            <h3>{place.name}</h3>
            <p className={styles.cost}>
              <strong>{cost}</strong> {cost === 1 ? 'unit' : 'units'} of your 14
            </p>
            <p>{via.length > 0 ? `From Home, via the ${via.join(' and the ')}.` : selected === 'home' ? 'No travel required.' : 'One hop from Home.'}</p>
            <p>{place.note}</p>
            <p className={styles.does}>{place.does}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Narrator(): ReactNode {
  return (
    <section className={styles.desk}>
      <div className={styles.wrap}>
        <div className={styles.intro}>
          <h2>The world is absurd. The narrator is not.</h2>
          <p>
            Nobody in this town finds any of it unusual. The narrator&rsquo;s job is to calmly document
            the magnificent disaster that is human civilization.
          </p>
        </div>
        <div className={styles.papers}>
          <article className={styles.news}>
            <h3>This week&rsquo;s news</h3>
            <p className={styles.headline}>Local man promoted after accidentally attending management meeting</p>
            <ul>
              <li>Scientists discover coffee may contain traces of coffee</li>
              <li>City council replaces roundabouts with &ldquo;more confident intersections&rdquo;</li>
              <li>Pigeon elected Employee of the Month</li>
            </ul>
          </article>
          <article className={styles.letter}>
            <h3>From your employer</h3>
            <p>Congratulations.</p>
            <p>Due to your consistent ability to survive meetings that should have been emails, you have been promoted to:</p>
            <p className={styles.jobTitle}>Senior Associate Regional Assistant Coordination Specialist II</p>
            <p>+$8 per week.</p>
          </article>
          <article className={styles.notice}>
            <h3>From your landlord</h3>
            <p>The mold is now considered a structural feature.</p>
            <p>Therefore, it is your responsibility.</p>
          </article>
          <article className={styles.form}>
            <h3>Department of Forms</h3>
            <p>You require Form B-17. Unfortunately, Form B-17 may only be requested using Form B-17 Request Authorization.</p>
            <ul>
              <li>Ask politely</li>
              <li>Complete Form A-93</li>
              <li>Return home and question your existence</li>
            </ul>
          </article>
        </div>
      </div>
    </section>
  );
}

const GOOSE: {week: number; text: string; stage: GooseStage}[] = [
  {week: 8, text: 'A goose watches you.', stage: 'watching'},
  {week: 17, text: 'It is the same goose.', stage: 'watching'},
  {week: 52, text: 'The goose appears financially comfortable.', stage: 'comfortable'},
  {week: 109, text: 'The goose owns rental property.', stage: 'landlord'},
  {week: 183, text: 'You now work for the goose.', stage: 'employer'},
];

function Goose(): ReactNode {
  return (
    <section className={styles.yellow}>
      <div className={styles.wrap}>
        <div className={styles.intro}>
          <h2>There is a goose</h2>
          <p>It carries over from one life to the next. It will not be explained.</p>
        </div>
        <ol className={styles.goose}>
          {GOOSE.map((entry) => (
            <li key={entry.week}>
              <GoosePanel stage={entry.stage} />
              <h3>Week {entry.week}</h3>
              <p>{entry.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const LADDERS = [
  ['Dishwasher', 'Line Cook', 'Shift Supervisor', 'Restaurant Manager', 'Regional Director of Preventable Disasters'],
  ['Data Entry Clerk', 'Junior Administrator', 'Systems Administrator', 'Infrastructure Engineer', 'Person Blamed When Wi-Fi Stops'],
  ['Friend\'s sofa', 'Shared room', 'Cheap studio', 'Decent apartment', 'Suspiciously empty penthouse'],
];

function Ladders(): ReactNode {
  return (
    <section className={styles.paper}>
      <div className={styles.wrap}>
        <div className={styles.intro}>
          <h2>Climb something</h2>
          <p>
            Careers and housing both go up, and both get stranger near the top. Start at the bottom
            rung, as everyone does.
          </p>
        </div>
        <div className={styles.ladders}>
          {LADDERS.map((rungs) => (
            <ol key={rungs[0]} className={styles.ladder}>
              {rungs.map((rung) => <li key={rung}>{rung}</li>)}
            </ol>
          ))}
        </div>
      </div>
    </section>
  );
}

function Modes(): ReactNode {
  return (
    <section className={styles.sky}>
      <div className={`${styles.wrap} ${styles.split}`}>
        <div>
          <h2>Three ways to live</h2>
          <dl className={styles.modes}>
            <dt>Classic</dt>
            <dd>
              Reach your chosen goals before a computer-controlled rival does. The rival might be a
              career obsessive, a social climber or a chaos goblin. It plays by the same rules as you,
              with no invisible money.
            </dd>
            <dt>Open Life</dt>
            <dd>No rival and no end date. Long enough to meet the goose properly.</dd>
            <dt>Challenge</dt>
            <dd>One predefined predicament. For example: maintain happiness while working in enterprise IT.</dd>
          </dl>
        </div>
        <div className={styles.race}><RaceScene /></div>
      </div>
    </section>
  );
}

const DOCS = [
  ['/docs/games/vision', 'Vision', 'Why the game exists, and what it refuses to be.'],
  ['/docs/games/narrative-voice', 'Narrative voice', 'How the narrator talks, and the long-running gags.'],
  ['/docs/games/game-design', 'Game design', 'The mechanics, the map and the first scenario.'],
  ['/docs/games/engine-specification', 'Engine specification', 'Types, systems, testing and delivery phases.'],
  ['/docs/games/text-client', 'Text client', 'The first way to play, built to prove the engine.'],
];

function Progress(): ReactNode {
  return (
    <section className={styles.paper}>
      <div className={`${styles.wrap} ${styles.split}`}>
        <div>
          <h2>Where it stands</h2>
          <p>
            The design is written down and the first scenario, Stable Life, exists as an early seed:
            eight locations, eight jobs, six courses, thirty events and a cast of eight. Headlines,
            achievements and businesses are still to be written, and the numbers are still moving.
          </p>
          <p>
            The rules come first. A separate <Link to={ENGINE_URL}>game engine</Link> owns every
            outcome, and the same seed and the same choices always produce the same life. A plain text
            version comes next. Pictures come after that.
          </p>
          <p className={styles.motto}>The writing may be ridiculous. The rules may not be arbitrary.</p>
        </div>
        <nav aria-label="Design documents">
          <ul className={styles.docs}>
            {DOCS.map(([to, title, text]) => (
              <li key={to}>
                <Link to={to}>
                  <strong>{title}</strong>
                  <span>{text}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </section>
  );
}

export default function Home(): ReactNode {
  return (
    <Layout
      noFooter
      title="A satirical life simulator"
      description="A satirical life simulator in the lineage of Jones in the Fast Lane: fourteen half-days a week, fifty-two weeks, and a goose.">
      <main className={styles.page}>
        <Hero />
        <Week />
        <Town />
        <Narrator />
        <Goose />
        <Ladders />
        <Modes />
        <Progress />
      </main>
    </Layout>
  );
}
