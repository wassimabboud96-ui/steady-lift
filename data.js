(function (root) {
  // Exercise library. step = smallest sensible jump in kg; start = beginner start weight as a
  // fraction of body weight (per hand for dumbbells); bw = bodyweight move (progress by reps).
  const EXERCISES = [];
  function x(id, name, pattern, equip, step, start, howto, cues, mistakes, extra) {
    EXERCISES.push(Object.assign({ id, name, pattern, equip, step, start, howto, cues, mistakes }, extra || {}));
  }

  x('squat_bb', 'Barbell back squat', 'squat', 'gym', 5, 0.6,
    ['Set the bar on your upper back (not your neck), feet shoulder-width, toes slightly out.', 'Breathe in, brace your stomach, and sit down between your hips.', 'Go as deep as you can with a flat back, ideally thighs parallel or lower.', 'Push the floor away and stand up, keeping the bar over mid-foot.'],
    ['Knees track over toes', 'Chest proud, whole foot stays flat'], ['Knees caving in', 'Heels lifting or back rounding at the bottom']);
  x('squat_goblet', 'Goblet squat', 'squat', 'db', 2, 0.2,
    ['Hold one dumbbell upright against your chest with both hands.', 'Feet shoulder-width, toes slightly out.', 'Sit straight down between your knees, elbows inside your knees.', 'Stand up by pushing through the whole foot.'],
    ['Keep the weight close to your chest', 'Elbows pry the knees out'], ['Leaning forward and letting the weight pull you', 'Cutting depth short']);
  x('squat_press', 'Leg press', 'squat', 'gym', 5, 1.0,
    ['Sit with your back and hips flat on the pad, feet shoulder-width on the plate.', 'Lower until your knees are about 90 degrees without your hips curling up.', 'Press through the whole foot until your legs are almost straight.'],
    ['Lower slowly for 2 seconds', 'Hips stay glued to the seat'], ['Locking the knees hard at the top', 'Bouncing out of the bottom']);
  x('squat_bw', 'Bodyweight squat', 'squat', 'bw', 2.5, 0,
    ['Feet shoulder-width, toes slightly out, arms in front for balance.', 'Sit down and back as if onto a low chair, chest up.', 'Stand up by pushing the floor away.'],
    ['Knees follow toes', 'Weight on the whole foot'], ['Heels lifting', 'Knees collapsing inward'],
    { bw: true, harder: 'Slow it down (3 seconds down), pause 2 seconds at the bottom, or hold a loaded backpack at your chest.' });

  x('hinge_rdl', 'Romanian deadlift', 'hinge', 'gym', 5, 0.6,
    ['Stand holding the bar at your thighs, knees slightly bent.', 'Push your hips straight back, sliding the bar down your legs.', 'Lower until you feel a strong hamstring stretch (around mid-shin), back flat.', 'Squeeze your glutes and drive the hips forward to stand.'],
    ['Hips back, not down', 'Bar stays touching your legs'], ['Rounding the lower back', 'Turning it into a squat']);
  x('hinge_db_rdl', 'Dumbbell Romanian deadlift', 'hinge', 'db', 2, 0.2,
    ['Hold a dumbbell in each hand in front of your thighs, knees slightly bent.', 'Push your hips back and slide the dumbbells down your legs.', 'Stop at a strong hamstring stretch with a flat back.', 'Drive your hips forward to stand tall.'],
    ['Hips back, back flat', 'Dumbbells stay close to your legs'], ['Rounding the back', 'Bending the knees more each rep']);
  x('hinge_bridge', 'Glute bridge', 'hinge', 'bw', 2.5, 0,
    ['Lie on your back, knees bent, feet flat close to your hips.', 'Press through your heels and lift your hips until your body is a straight line.', 'Squeeze your glutes for a second, then lower slowly.'],
    ['Ribs down, squeeze at the top', 'Push through the heels'], ['Arching the lower back at the top', 'Pushing through the toes'],
    { bw: true, harder: 'Do it on one leg, pause 3 seconds at the top, or rest your feet on a chair.', role: 'a' });

  x('hpush_bench', 'Bench press', 'hpush', 'gym', 2.5, 0.5,
    ['Lie with eyes under the bar, feet flat, shoulder blades pulled back and down.', 'Unrack, lower the bar to the middle of your chest with elbows about 45 degrees from your body.', 'Press up and slightly back until your arms are straight.'],
    ['Shoulder blades stay pinched', 'Wrists stacked over elbows'], ['Flaring elbows to 90 degrees', 'Bouncing the bar off your chest']);
  x('hpush_db', 'Dumbbell bench press', 'hpush', 'db', 2, 0.17,
    ['Lie on a bench (or the floor) with a dumbbell in each hand over your chest.', 'Lower until your upper arms are level with the bench, elbows about 45 degrees out.', 'Press up until your arms are straight.'],
    ['Wrists straight over elbows', 'Control the way down'], ['Dropping the weights out wide', 'Arching the back off the bench']);
  x('hpush_pushup', 'Push-up', 'hpush', 'bw', 2.5, 0,
    ['Hands just wider than shoulders, body in one straight line from head to heels.', 'Lower your chest to just above the floor, elbows about 45 degrees from your body.', 'Press the floor away until your arms are straight.'],
    ['Squeeze your glutes and stomach', 'Whole body moves as one piece'], ['Sagging hips', 'Only moving the head forward'],
    { bw: true, harder: 'Slow down (3 seconds lowering), put your feet on a chair, or pause 1 second at the bottom. Too hard? Hands on a counter or table.' });

  x('vpush_ohp', 'Overhead press', 'vpush', 'gym', 2.5, 0.3,
    ['Bar at your collarbones, hands just outside the shoulders, elbows slightly in front.', 'Squeeze your glutes and stomach, press the bar straight up, moving your head back out of the way.', 'Finish with the bar over mid-foot and arms straight, then lower under control.'],
    ['Ribs down, glutes tight', 'Push your head through at the top'], ['Leaning back hard', 'Pressing the bar out in front of you']);
  x('vpush_db', 'Dumbbell shoulder press', 'vpush', 'db', 2, 0.12,
    ['Hold the dumbbells at shoulder height, palms forward.', 'Press them up until your arms are straight above your shoulders.', 'Lower to ear level with control.'],
    ['Stomach tight, no back arch', 'Dumbbells travel in a slight arc'], ['Arching the lower back', 'Half-reps at the top']);
  x('vpush_pike', 'Pike push-up', 'vpush', 'bw', 2.5, 0,
    ['Start in a push-up position, walk your feet in and lift your hips high into an upside-down V.', 'Bend your elbows and lower the top of your head toward the floor between your hands.', 'Press back up.'],
    ['Hips stay high', 'Elbows point slightly back'], ['Turning it into a regular push-up', 'Bouncing off the floor'],
    { bw: true, harder: 'Raise your feet on a chair, lower slower, or add a 2-second pause at the bottom.' });

  x('hpull_row', 'Barbell row', 'hpull', 'gym', 2.5, 0.4,
    ['Hold the bar, hinge until your torso is about 45 degrees, back flat, knees soft.', 'Pull the bar to your lower ribs, elbows close to your body.', 'Squeeze your shoulder blades, then lower with control.'],
    ['Pull with your elbows, not your hands', 'Back stays flat'], ['Jerking with the whole body', 'Standing up taller each rep']);
  x('hpull_db', 'One-arm dumbbell row', 'hpull', 'db', 2, 0.17,
    ['Put one hand and knee on a bench or chair, back flat, dumbbell in the other hand.', 'Pull the dumbbell toward your hip, elbow close to your body.', 'Lower fully, feel the stretch, repeat. Do all reps, then switch sides.'],
    ['Think "elbow to hip"', 'Shoulders stay square to the floor'], ['Twisting the torso to cheat', 'Short, jerky reps']);
  x('hpull_inv', 'Inverted row (sturdy table)', 'hpull', 'bw', 2.5, 0,
    ['Lie under a very sturdy table, grip the edge, body straight with heels on the floor.', 'Pull your chest up to the edge.', 'Lower slowly until your arms are straight.'],
    ['Body stays like a plank', 'Pull your shoulder blades together'], ['Sagging hips', 'Using a table that can slide or tip'],
    { bw: true, harder: 'Put your feet on a chair, slow the lowering to 3 seconds, or pause 1 second at the top.' });
  x('hpull_pack', 'Bent-over backpack row', 'hpull', 'bw', 2.5, 0,
    ['Load a backpack with books and hold it by the top handle or straps.', 'Hinge forward with a flat back, knees soft.', 'Pull the backpack toward your belly, elbows close, then lower slowly.'],
    ['Back flat, hips back', 'Squeeze your shoulder blades'], ['Rounding the back', 'Swinging the bag'],
    { bw: true, harder: 'Add more books, slow the lowering, or pause 2 seconds at the top.' });

  x('vpull_pulldown', 'Lat pulldown', 'vpull', 'gym', 2.5, 0.5,
    ['Grip the bar a little wider than your shoulders and sit with your thighs under the pad.', 'Lean back slightly and pull the bar to your upper chest, driving elbows down.', 'Let it rise slowly until your arms are straight.'],
    ['Elbows to your back pockets', 'Chest up to meet the bar'], ['Pulling behind the neck', 'Leaning way back and swinging']);

  x('lunge_db', 'Dumbbell reverse lunge', 'lunge', 'db', 2, 0.12,
    ['Hold a dumbbell in each hand and stand tall.', 'Step one foot back and lower until the back knee almost touches the floor.', 'Push through the front foot to stand. Alternate legs.'],
    ['Front shin stays near vertical', 'Chest up'], ['Front knee collapsing in', 'Taking a tiny step']);
  x('lunge_split', 'Split squat', 'lunge', 'bw', 2.5, 0,
    ['Stand with one foot a long step in front of the other.', 'Lower straight down until the back knee almost touches the floor.', 'Push up through the front foot. Do all reps, then switch legs.'],
    ['Torso upright', 'Weight mostly on the front foot'], ['Stepping forward as you rise', 'Front heel lifting'],
    { bw: true, harder: 'Put the back foot on a chair, slow the lowering, or hold a loaded backpack.' });

  x('delts_lat', 'Dumbbell lateral raise', 'delts', 'db', 1, 0.05,
    ['Hold light dumbbells at your sides with a slight bend in your elbows.', 'Raise your arms out to the sides up to shoulder height.', 'Lower slowly, taking 2 to 3 seconds.'],
    ['Lead with your elbows', 'Use light weights and control'], ['Swinging the body', 'Shrugging toward your ears']);
  x('delts_y', 'Prone Y-raise', 'delts', 'bw', 2.5, 0,
    ['Lie face down, arms stretched overhead in a Y shape, thumbs up.', 'Lift your arms a few inches off the floor by squeezing your upper back.', 'Hold 1 second, lower slowly.'],
    ['Small, controlled lift', 'Neck stays long'], ['Lifting the chest with the lower back', 'Throwing the arms up'],
    { bw: true, harder: 'Hold for 3 seconds at the top, or hold a light book in each hand.' });

  x('biceps_curl', 'Dumbbell biceps curl', 'biceps', 'db', 1, 0.08,
    ['Hold dumbbells at your sides, palms forward, elbows tucked in.', 'Curl them up toward your shoulders without moving your elbows.', 'Lower slowly for 2 to 3 seconds.'],
    ['Elbows pinned to your sides', 'Lower slower than you lift'], ['Swinging your body', 'Letting elbows drift forward']);
  x('biceps_pack', 'Backpack biceps curl', 'biceps', 'bw', 2.5, 0,
    ['Hold a loaded backpack by its top handle, arm at your side.', 'Curl it up toward your shoulder, elbow fixed.', 'Lower slowly. Do all reps, then switch arms.'],
    ['Elbow stays at your side', 'Slow lowering'], ['Swinging the bag', 'Shrugging the shoulder'],
    { bw: true, harder: 'Add more books or slow the lowering to 4 seconds.' });

  x('triceps_ext', 'Overhead dumbbell triceps extension', 'triceps', 'db', 1, 0.12,
    ['Hold one dumbbell with both hands overhead, arms straight.', 'Bend your elbows to lower it behind your head, elbows pointing forward.', 'Straighten your arms to return.'],
    ['Elbows stay close to your ears', 'Ribs down'], ['Flaring elbows wide', 'Arching the lower back']);
  x('triceps_diamond', 'Close-grip push-up', 'triceps', 'bw', 2.5, 0,
    ['Push-up position with hands closer than your shoulders, under your chest.', 'Lower with elbows brushing your sides.', 'Press back up.'],
    ['Elbows hug your ribs', 'Body in one line'], ['Sagging hips', 'Elbows flaring'],
    { bw: true, harder: 'Slow down, pause at the bottom, or put your feet on a chair. Too hard? Do them on your knees.' });

  x('core_deadbug', 'Dead bug', 'core', 'bw', 2.5, 0,
    ['Lie on your back, arms up, hips and knees at 90 degrees.', 'Press your lower back into the floor and slowly lower the opposite arm and leg.', 'Return and switch sides. One rep = both sides.'],
    ['Lower back stays glued down', 'Breathe out as you extend'], ['Back arching off the floor', 'Moving fast'],
    { bw: true, harder: 'Move slower (4 seconds each way) or hold a light book in each hand.' });
  x('core_birddog', 'Bird dog', 'core', 'bw', 2.5, 0,
    ['On hands and knees, back flat.', 'Reach one arm forward and the opposite leg back until they are level with your back.', 'Pause 2 seconds, return, switch sides. One rep = both sides.'],
    ['Hips stay level', 'Reach long, don\'t lift high'], ['Rotating the hips', 'Arching the lower back'],
    { bw: true, harder: 'Pause 5 seconds at full reach or touch elbow to knee under your body between reps.' });

  x('calf', 'Calf raise', 'calf', 'bw', 2.5, 0,
    ['Stand on the edge of a step (hold a wall for balance), heels hanging off.', 'Rise as high as you can on your toes, pause a second.', 'Lower below the step level for a full stretch.'],
    ['Full stretch at the bottom', 'Pause at the top'], ['Bouncing', 'Half range of motion'],
    { bw: true, harder: 'Go single-leg, slow the lowering to 3 seconds, or hold a dumbbell.' });

  const U1 = [['hpush', 'c'], ['hpull', 'c'], ['vpush', 'a'], ['vpull', 'a'], ['biceps', 'a'], ['triceps', 'a']];
  const U2 = [['vpush', 'c'], ['vpull', 'c'], ['hpush', 'a'], ['hpull', 'a'], ['delts', 'a'], ['triceps', 'a']];
  const L1 = [['squat', 'c'], ['hinge', 'a'], ['lunge', 'a'], ['calf', 'a'], ['core', 'a']];
  const L2 = [['hinge', 'c'], ['squat', 'a'], ['lunge', 'a'], ['calf', 'a'], ['core', 'a']];
  const TEMPLATES = {
    2: [
      { name: 'Full body A', slots: [['squat', 'c'], ['hpush', 'c'], ['hpull', 'c'], ['hinge', 'a'], ['core', 'a']] },
      { name: 'Full body B', slots: [['hinge', 'c'], ['vpush', 'c'], ['vpull', 'c'], ['lunge', 'a'], ['core', 'a']] }
    ],
    3: [
      { name: 'Full body A', slots: [['squat', 'c'], ['hpush', 'c'], ['hpull', 'c'], ['hinge', 'a'], ['core', 'a']] },
      { name: 'Full body B', slots: [['hinge', 'c'], ['vpush', 'c'], ['vpull', 'c'], ['lunge', 'a'], ['core', 'a']] },
      { name: 'Full body C', slots: [['lunge', 'c'], ['hpush', 'c'], ['vpull', 'c'], ['delts', 'a'], ['calf', 'a']] }
    ],
    4: [
      { name: 'Upper A', slots: U1 }, { name: 'Lower A', slots: L1 },
      { name: 'Upper B', slots: U2 }, { name: 'Lower B', slots: L2 }
    ],
    5: [
      { name: 'Push', slots: [['hpush', 'c'], ['vpush', 'c'], ['delts', 'a'], ['triceps', 'a'], ['core', 'a']] },
      { name: 'Pull', slots: [['hpull', 'c'], ['vpull', 'c'], ['biceps', 'a'], ['delts', 'a'], ['core', 'a']] },
      { name: 'Legs', slots: L1 },
      { name: 'Upper', slots: U1 },
      { name: 'Lower', slots: L2 }
    ]
  };

  root.SL_DATA = { EXERCISES, TEMPLATES };
  if (typeof module !== 'undefined') module.exports = root.SL_DATA;
})(typeof window !== 'undefined' ? window : globalThis);
