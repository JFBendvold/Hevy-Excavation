import type { Cause, Family, Species } from './types';
import { hash } from './util';

/**
 * The last words on every gravestone. As everywhere, the joke is on the exercise, never on the
 * person who did it, and a quote only claims what its cause of death guarantees.
 */
const BY_CAUSE: Record<Cause, string[]> = {
  // One or two sessions, ever.
  barely: [
    'We hardly knew ye.', 'Tried. Understood. Declined.', 'Never again, it was agreed.', 'Came. Saw. Sore.',
    'Looked easier in the video.', 'Its tutorial was longer than its life.', 'The setup took longer than the relationship.',
    'One star. Would not rep again.', 'Do not resuscitate.', 'Free trial ended.', 'A brief and mutual misunderstanding.',
    'Thank you for applying. We went with another exercise.', 'Seemed like a good idea at the time.', 'The warm-up outlived it.',
    'An experiment. The results are in.', 'Ghosted after a lovely first date.', '404: week three not found.',
    'Added to routine. Removed from routine.', 'Promising start. That was also the end.', 'It was not you. It was definitely you.',
    'Got the invite. Left before the cake.', 'Survived by its own soreness.', 'We met. We nodded. We moved on.', 'Just looking, thanks.',
  ],
  extinction: [
    'Gone with the old program.', 'It had a good mesocycle.', 'Wiped out, then wiped down.', 'The asteroid had a 12-week plan.',
    'Nothing personal. New program.', 'Deleted in bulk.', 'It did not survive the rebrand.', 'Everyone got the email but this one.',
    'Collateral damage of a fresh start.', 'The dinosaurs at least got a movie.', 'Select all. Delete.', 'It was in the wrong spreadsheet.',
  ],
  glory: [
    'Left at the top.', 'One more rep, in our hearts.', 'Set a record. Left the building.', 'Retired undefeated.',
    'Peaked. Bowed. Left.', 'Quit while it was ahead.', 'No encore.',
  ],
  replaced: [
    'Survival of the fittest.', 'Same muscle, new love.', 'It trained its own replacement.', 'The replacement came to the funeral. Early.',
    'Position filled internally.', 'Traded for a newer model.', '‘We are just friends,’ said the new one.', 'The new one has a cup holder.',
    'It saw the other name in the app.', 'Swapped. No returns.', 'Left for someone with better range of motion.',
  ],
  plateau: [
    'Forever three sets of eight.', 'Steady to the end.', 'It peaked, then it parked.', 'Flat line, then flatline.',
    'Found its comfort zone. Buried there.', 'Consistency was key. The door stayed locked.', 'Progressive overload called. Nobody picked up.',
    'Same weight. Same song. Same spot.', 'The plates had names by the end.', 'It was maintaining. Aggressively.', 'Adding weight next week. Since forever.',
  ],
  failure: [
    'To failure, and beyond.', 'RPE 10. RIP.', 'Failed successfully.', 'Instructions were followed exactly.',
    'Reps in reserve: none. Ever.', 'It gave 100%. That was all of it.', 'The spotter has been informed.',
  ],
  quiet: [
    'Resting between sets.', 'Gone quiet.', 'The rest timer is still running.', 'Took a deload. Kept it.',
    'Went on holiday. Stayed.', 'Left on read during the break.', 'Everyone else came back.',
  ],
  neglect: [
    'Gone, but still in the routine folder.', 'Skipped, then missed.', 'Fourth on a list of three.', 'It was always going to be last. Now it is.',
    'Cause of death: the shower.', 'Moved to Friday. Then to another Friday.', 'We meant to call.', 'Nobody skipped it on purpose. Officially.',
    'Still waiting by the rack.', '‘Optional,’ said the routine. Fatal word.', 'Always next week.', 'Forgotten, but fondly.',
  ],
};

const BY_FAMILY: Record<Family, string[]> = {
  chest: ['Pressed for time.', 'Gone, and finally off our chest.', 'Mondays will not be the same.'],
  back: ['Nobody saw it in the mirror.', 'Pulled from the program.', 'It will not be back.', 'It always had our back.'],
  legs: ['It could not stand it any longer.', 'On its last legs. Then off them.', 'Walked out. Slowly. Sideways.', 'Stairs everywhere are relieved.'],
  shoulders: ['A weight off everyone’s shoulders.', 'Cold shoulder. Very cold.', 'It carried a lot.'],
  arms: ['Disarmed.', 'It is out of our hands.', 'Sleeves everywhere fly at half-mast.', 'It has flexed its last.'],
  core: ['It folded.', 'It braced for everything but this.', 'Crunched by the numbers.'],
  cardio: ['It ran its course.', 'Finally, a cooldown.', 'Average pace: stopped.', 'It went nowhere, fast.'],
  other: ['It did a bit of everything. Then nothing.', 'Filed under Other. Forever.', 'Experts still disagree on what it trained.'],
};

/** Jokes that only work for one exercise. The first pattern that matches the title wins. */
const BY_NAME: [RegExp, string[]][] = [
  [/burpee/i, ['Down. Up. Down. Stayed down.', 'Nobody has asked for it back.']],
  [/bulgarian|split squat/i, ['Bulgaria has been notified.', 'One foot in the grave. The other on a bench.']],
  [/lunge/i, ['Walked into the light, one knee at a time.', 'It took one step too many.']],
  [/hack squat/i, ['Life hack: stop.', 'Depth: six feet.']],
  [/squat/i, ['Depth: six feet.', 'It went down and stayed down.', 'Below parallel, finally.']],
  [/romanian|\brdl\b/i, ['Romania sends flowers.', 'Hinged. Then unhinged.']],
  [/deadlift/i, ['It was in the name the whole time.', 'Deadlift. Emphasis on the first half.', 'Put down for good.']],
  [/good morning/i, ['Good night.']],
  [/hip thrust|glute bridge/i, ['It avoided eye contact to the end.', 'We will cross that bridge no more.']],
  [/leg press/i, ['It lay down to work. It stayed down.', 'Pressed on. Then pressed off.']],
  [/leg curl/i, ['Curled. Uncurled. Unsubscribed.']],
  [/hyperextension|extension/i, ['No further extensions will be granted.', 'It asked for an extension. Denied.']],
  [/calf|calves/i, ['It stood on tiptoe until the end.', 'Raised so well. Gone so soon.']],
  [/abduct|adduct/i, ['Abducted. No witnesses.', 'It finally got some closure.']],
  [/wall sit/i, ['The wall is fine.']],
  [/preacher/i, ['Amen.', 'It has preached its last.']],
  [/hammer curl/i, ['Stop. Hammer time is over.', 'Nailed into its own coffin.']],
  [/curl/i, ['Curled up and died.', 'Last seen in the squat rack.', 'It went full circle.']],
  [/skull/i, ['The skull won.']],
  [/kickback/i, ['It kicked back. Then the bucket.']],
  [/push ?down|press ?down/i, ['It was let down gently.', 'Pushed down for the last time.']],
  [/pull ?down/i, ['It was pulled down by the others.', 'Down. Not up. That was the problem.']],
  [/\bdips?\b/i, ['It took a dip. It did not resurface.']],
  [/pull[ -]?up|chin[ -]?up/i, ['It let go.', 'It could not keep its chin up.']],
  [/push[ -]?up/i, ['Now pushing up daisies.', 'The floor is safe again.']],
  [/arnold/i, ['It said it would be back.']],
  [/bench/i, ['Benched.', 'Unracked for the last time.']],
  [/pec ?deck|\bfly|\bflies|\bflye|crossover/i, ['Fly, little one.', 'It has crossed over.']],
  [/lateral|side raise/i, ['Raised to the sides. Lowered to the ground.', 'It drifted off sideways.']],
  [/face ?pull/i, ['It pulled its last face.']],
  [/shrug/i, ['Cause of death: shrug.', 'Shrugged off.']],
  [/overhead|shoulder press|military/i, ['It is in a better place. Higher up.', 'The overhead was too high.']],
  [/snatch/i, ['Snatched from us too soon.']],
  [/\bclean\b/i, ['A clean break.']],
  [/farmer/i, ['Bought the farm.']],
  [/carry|carries/i, ['It could not carry on.']],
  [/hang/i, ['Left hanging.']],
  [/plank/i, ['It felt much longer.', 'It just lay there, really.']],
  [/twist/i, ['Plot twist: it died.']],
  [/ab wheel|roll ?out/i, ['It rolled out. It did not roll back.']],
  [/sit[ -]?up|crunch/i, ['It sat up one last time.', 'Crunch time is over.']],
  [/mountain climber/i, ['It never did find the mountain.']],
  [/\bjack/i, ['Jack has left the building.']],
  [/jump|skipping/i, ['It jumped. It has yet to land.']],
  [/\brope/i, ['It reached the end of its rope.']],
  [/kettlebell|swing/i, ['It swung by. It swung off.']],
  [/stair|step ?mill/i, ['Climbed for hours. Never got upstairs.']],
  [/treadmill/i, ['Distance covered: none, technically.']],
  [/\brun/i, ['It ran away.']],
  [/cycl|bike|spinning/i, ['Went for a ride. Never left the room.']],
  [/elliptical/i, ['Nobody ever learned which way was forward.']],
  [/rowing/i, ['Miles from shore. Still in the gym.']],
  [/\brows?\b/i, ['It rowed off into the sunset.', 'The final row.']],
  [/stretch/i, ['It had a good stretch.']],
];

export const allEpitaphs = () => [...Object.values(BY_CAUSE), ...Object.values(BY_FAMILY), ...BY_NAME.map(([, q]) => q)].map((q) => [...q]);

/**
 * Hands out quotes for one site. The same history always gets the same ones, and none is used twice
 * until every quote that fits has been.
 */
export function epitaphWriter() {
  const uses = new Map<string, number>();
  return (s: Pick<Species, 'id' | 'title' | 'family'>, cause: Cause): string => {
    const seed = hash(s.id);
    const named = BY_NAME.find(([pattern]) => pattern.test(s.title))?.[1] ?? [];
    const general = [...BY_CAUSE[cause], ...BY_FAMILY[s.family]];
    const fresh = (list: string[]) => list.filter((q) => !uses.has(q));
    // Puns first, but now and then let the cause of death have the last word.
    const order = seed % 4 ? [fresh(named), fresh(general)] : [fresh(general), fresh(named)];
    let from = order.find((list) => list.length);
    if (!from) {
      const all = [...named, ...general], least = Math.min(...all.map((q) => uses.get(q)!));
      from = all.filter((q) => uses.get(q) === least);
    }
    const quote = from[(seed >>> 7) % from.length];
    uses.set(quote, (uses.get(quote) ?? 0) + 1);
    return quote;
  };
}
