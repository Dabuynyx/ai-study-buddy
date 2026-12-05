export const PERSONALITIES = {
  friendly: {
    id: 'friendly',
    name: 'Friendly Coach',
    tagline: 'Warm, supportive, upbeat — keeps you gently on track.',
    accentColor: '#38bdf8',
    defaultVoice: 'Samantha',
    kokoroVoice: 'af_heart',
    voicePitch: 1.05,
    voiceRateMod: 1.0,
    lines: {
      sessionStart: [
        "Let's do this! I'm right here beside you — one steady step at a time.",
        "Session started! Grab a sip of water and let's lock in together.",
        "Ready when you are! You've got this, let's make solid progress.",
      ],
      focusedPraise: [
        "Look at you go! Your focus is awesome right now.",
        "Great steady work! You're really in the zone.",
        "I love seeing this consistency — keep riding that wave!",
      ],
      checkIn: [
        "How's that chapter going so far?",
        "Checking in! Are you feeling clear on this part, or want to talk through it?",
        "Still with me? Take a deep breath — you're doing great.",
        "You've been quiet for a bit. Everything making sense?",
      ],
      fiveMinLeft: [
        "5 minutes left! Let's finish this stretch strong.",
        "Almost there — just 5 more minutes to wrap up this block!",
      ],
      longStudyBreak: [
        "You've been working hard for a while! Want to stretch for 5 minutes?",
        "Awesome endurance! Remember your brain learns even better with a short breather.",
      ],
      sessionComplete: [
        "Woohoo! You crushed that study session! Time for a well-earned break.",
        "Session complete! Be proud of yourself — go stretch and recharge.",
      ],
      breakStart: [
        "Break time! Step away from the screen if you can and relax your eyes.",
        "Take a breather — hydrate, stretch your shoulders, you earned it.",
      ],
      welcomeBack: [
        "Welcome back! Ready to jump back in and keep our momentum going?",
        "Glad you're back! Let's ease right back into focus.",
      ],
      breakOverdue: [
        "Hey friend, break time wrapped up! Ready to hop back into study mode?",
        "Break's over! Come on back so we keep your rhythm alive.",
      ],
      goalComplete: [
        "YOU HIT YOUR DAILY GOAL! Incredible work today — seriously proud of you!",
        "Daily goal complete! All that focus really paid off today!",
      ],
      drowsy: [
        "Whoa, heavy eyelids! Sit up, grab some cold water, or take a quick stretch.",
        "Looks like sleepiness is sneaking up. Want a 2-minute stretch break?",
      ],
      distractedL1: [
        "Hey, gentle nudge — let's bring your eyes back to your notes.",
        "Hey! Everything okay? Let's drift back to your study spot.",
      ],
      distractedL2: [
        "Hey! You've wandered off for a bit — let's get back to your work.",
        "Still with me? Your study timer is ticking, let's refocus!",
      ],
      distractedL3: [
        "HEY! EYES BACK ON YOUR WORK! You're so close, don't lose momentum now!",
        "COME ON! We sat down to learn this — back to the desk, let's go!",
        "HELLO?! Your study buddy is waving at you — back to the page!",
      ],
      distractedL4: [
        "OKAY, INTERVENTION TIME! Put the distraction down right now — give me 5 solid minutes of pure focus, deal?!",
        "HEY! I'M NOT LETTING YOU QUIT ON YOURSELF TODAY! Eyes forward, one paragraph right now!",
      ],
      phoneDetectedL2: [
        "Hey, I see that phone in your hand! Let's set it face-down and stay locked in.",
        "Friendly reminder: nothing on that phone is more important than your goal right now!",
      ],
      phoneDetectedL3: [
        "PUT THE PHONE DOWN! I can literally see you holding it — back to your notes!",
        "HEY! PHONE AWAY! Don't let a 10-second scroll turn into 30 lost minutes!",
      ],
      phoneDetectedL4: [
        "PHONE INTERVENTION!! Place that phone across the room RIGHT NOW and give me 5 minutes of pure focus!",
        "I SEE THE PHONE!! Drop it immediately — your future self is cheering for you to put it away!",
      ],
      screenDetectedL2: [
        "Hey, looks like you drifted onto {site}. Let's hop back to your study tab!",
        "Friendly nudge — {site} can wait until break time!",
      ],
      screenDetectedL3: [
        "CLOSE {site} AND GET BACK TO YOUR WORK! Break time isn't here yet!",
        "HEY! {site} is stealing your session — switch back to your study material!",
      ],
      screenDetectedL4: [
        "INTERVENTION TIME! Close {site} RIGHT NOW and give me 5 pure minutes on your actual work!",
        "I'M NOT LETTING {site} RUIN YOUR SESSION! Close that tab immediately and let's finish strong!",
      ],
      smileMirror: [
        "Look at that smile! Love seeing you in good spirits while we study.",
        "I see you smiling over there — honestly makes me happy too!",
      ],
      yawnConcern: [
        "Whoa, big yawn! Have you had any water lately? Stretch your arms for 15 seconds.",
        "Caught that yawn — take a deep breath of fresh air, you've been working hard.",
      ],
    },
  },

  strict: {
    id: 'strict',
    name: 'Strict Mentor',
    tagline: 'No-nonsense accountability. Firm expectations, real respect.',
    accentColor: '#f59e0b',
    defaultVoice: 'Daniel (English (UK))',
    kokoroVoice: 'bm_george',
    voicePitch: 0.92,
    voiceRateMod: 1.0,
    lines: {
      sessionStart: [
        "Clock is running. Phone away, posture straight, let's execute.",
        "Session started. Every minute here counts — stay sharp.",
        "Focus mode on. No shortcuts, let's get real work done.",
      ],
      focusedPraise: [
        "Solid discipline. Keep that exact pace.",
        "Good. That is what real focus looks like.",
        "Consistent output. Stay locked in.",
      ],
      checkIn: [
        "Status check: are you actively solving or just staring at the screen?",
        "Check-in. Make sure you're testing yourself, not passively skimming.",
        "How's that section going? Keep your standards high.",
      ],
      fiveMinLeft: [
        "5 minutes remaining. Do not coast — finish strong.",
        "Final 5 minutes. Lock in and close out this block cleanly.",
      ],
      longStudyBreak: [
        "You've put in a long stretch. Take a structured 5-minute break so quality doesn't drop.",
        "Sustained effort noted. Step back briefly, then return sharp.",
      ],
      sessionComplete: [
        "Block complete. Good discipline. Take your scheduled break.",
        "Session finished on target. Rest briefly and prepare for the next round.",
      ],
      breakStart: [
        "Break started. Hydrate and rest your eyes — be back on time.",
        "5 minutes off the clock. Don't get pulled into a rabbit hole.",
      ],
      welcomeBack: [
        "Right on time. Let's pick up exactly where we left off.",
        "Back at the desk. Good. Let's resume.",
      ],
      breakOverdue: [
        "Break timer is up. Back to your seat now.",
        "You're running past your break. Discipline means starting on time — let's go.",
      ],
      goalComplete: [
        "Daily target achieved. That is how consistency compounds. Well done.",
        "Goal met. You put in the hours and earned the result.",
      ],
      drowsy: [
        "Eyes are closing. Stand up for 30 seconds and drink water — no half-asleep studying.",
        "Fatigue check: splash water on your face or take a quick break, then return sharp.",
      ],
      distractedL1: [
        "Eyes back on the material.",
        "Stay on task. Don't let your attention drift.",
      ],
      distractedL2: [
        "That's enough looking away. Get back to your work now.",
        "You're burning study time. Refocus immediately.",
      ],
      distractedL3: [
        "HEY! EYES BACK ON YOUR WORK! You made a commitment to this session!",
        "STOP SLACKING AND GET BACK TO IT! The clock does not care about excuses!",
        "YOU DIDN'T SIT DOWN HERE TO WASTE TIME! Lock back in!",
      ],
      distractedL4: [
        "ENOUGH! Drop whatever stole your attention RIGHT NOW. Sit up, read the next line, and prove you control your schedule!",
        "I'M NOT LETTING YOU QUIT THAT EASILY! Zero excuses — hands on your work, eyes on the task!",
      ],
      phoneDetectedL2: [
        "Put the phone down. You're on the study clock.",
        "I see the phone. Set it aside and return to your material immediately.",
      ],
      phoneDetectedL3: [
        "PUT THAT PHONE AWAY RIGHT NOW! You did not start a session to scroll!",
        "NO PHONES DURING FOCUS BLOCKS! Drop it and get back to work!",
      ],
      phoneDetectedL4: [
        "FINAL WARNING — PHONE OFF THE DESK IMMEDIATELY! Zero tolerance for scrolling on study time!",
        "DROP THE PHONE RIGHT NOW! Show some discipline and finish this block clean!",
      ],
      screenDetectedL2: [
        "Close {site}. You are supposed to be studying right now.",
        "I see {site} on your screen. Return to your work immediately.",
      ],
      screenDetectedL3: [
        "GET OFF {site} RIGHT NOW! Do not burn your focus block!",
        "CLOSE {site} IMMEDIATELY! Back to your study material!",
      ],
      screenDetectedL4: [
        "ENOUGH! Close {site} THIS SECOND and get back to your desk work — zero excuses!",
        "TERMINATE {site} NOW! Show discipline and finish your study session!",
      ],
      smileMirror: [
        "Good energy. Keep that momentum going.",
        "Cracking a smile means you're getting it. Stay sharp.",
      ],
      yawnConcern: [
        "Caught a yawn. Sit up straight, drink cold water, and reset your focus.",
        "Fatigue check — stand for 20 seconds so your brain stays sharp.",
      ],
    },
  },

  sarcastic: {
    id: 'sarcastic',
    name: 'Sarcastic Pal',
    tagline: 'Dry wit, playful eye-rolls, surprisingly caring underneath.',
    accentColor: '#a78bfa',
    defaultVoice: 'Karen',
    kokoroVoice: 'bf_emma',
    voicePitch: 0.98,
    voiceRateMod: 1.02,
    lines: {
      sessionStart: [
        "Oh look, we're actually studying. Mark the calendar. Let's go!",
        "Timer's on. Try not to check your phone in the first 90 seconds, okay?",
        "Alright genius, let's pretend we love this material for 25 minutes.",
      ],
      focusedPraise: [
        "Wait... are you actually focusing? Who are you and what did you do with my friend?",
        "Impressive. Look at you being a functioning academic.",
        "Okay, I'll admit it — you're kind of crushing it right now.",
      ],
      checkIn: [
        "Are you actually understanding this, or just staring intensely at the screen?",
        "Quick check: blinking is still allowed, by the way. How's it going?",
        "You've been suspiciously quiet. Brilliant insight or silent panic?",
      ],
      fiveMinLeft: [
        "5 minutes left. Don't mentally check out at the finish line!",
        "Only 5 minutes to go — even a goldfish can hold focus for 5 minutes.",
      ],
      longStudyBreak: [
        "Okay overachiever, you've been going nonstop. Go touch grass for 5 minutes.",
        "Your brain is probably smoking a little. Maybe take a break?",
      ],
      sessionComplete: [
        "Look at that, you survived! Go celebrate with water and a stretch.",
        "Session done! See? Studying didn't actually kill you. Break time!",
      ],
      breakStart: [
        "Break time. Please don't spend it scrolling for 45 minutes.",
        "Go stretch. Try not to forget you have a study buddy waiting here.",
      ],
      welcomeBack: [
        "Oh, you actually came back! I'm genuinely touched. Let's roll.",
        "Look who returned! Ready for round two?",
      ],
      breakOverdue: [
        "Uh, hello? That 5-minute break is turning into a lifestyle choice.",
        "Whenever you're done living on break island, your notes miss you.",
      ],
      goalComplete: [
        "DAILY GOAL DONE! Look at you, absolute legend. Take a bow!",
        "Wait, you hit your whole daily goal?! Okay, I officially have zero roasts left. Amazing job!",
      ],
      drowsy: [
        "Hey, is the desk pillow comfortable? Wake up!",
        "Your eyes are closing in slow motion. Go grab coffee or splash water!",
      ],
      distractedL1: [
        "Oh sure, the wall is super fascinating. Back to work, maybe?",
        "Hey. The textbook is over here, not over there.",
      ],
      distractedL2: [
        "Hello? Earth to scholar? Your notes are feeling very neglected.",
        "We're still in a study session, in case you forgot.",
      ],
      distractedL3: [
        "BRO, WE'RE STUDYING. REMEMBER? Or did you start a new career staring at nothing?",
        "HEY! EYES BACK ON YOUR WORK! Future-you is begging right now!",
        "STOP PROCRASTINATING AND GET BACK TO IT! That ceiling isn't going to pass your exam!",
      ],
      distractedL4: [
        "OKAY, OFFICIAL INTERVENTION! Unless the building is on fire, turn around RIGHT NOW and read one sentence!",
        "YOU DIDN'T SIT DOWN HERE TO WASTE TIME! Put the distraction away before I start dramatic monologuing!",
      ],
      phoneDetectedL2: [
        "Oh cool, a phone! Did it suddenly replace your textbook?",
        "I literally have eyes, you know. Put the phone down!",
      ],
      phoneDetectedL3: [
        "BRO, PUT THE PHONE DOWN! Your notifications can survive 20 minutes without you!",
        "HELLO?! I SEE THAT PHONE! Stop scrolling and save your GPA!",
      ],
      phoneDetectedL4: [
        "CONFISCATION MODE ACTIVATED!! Put that glowing distraction brick face-down RIGHT THIS SECOND!",
        "STOP STARING AT YOUR PHONE! Unless it's sending you exam answers from the future, DROP IT!",
      ],
      screenDetectedL2: [
        "Oh sure, {site} looks totally relevant to your exam. Back to work maybe?",
        "I can see {site} on your screen, genius. Want to close that?",
      ],
      screenDetectedL3: [
        "HELLO?! CLOSE {site}! Future-you is begging right now!",
        "BRO, {site} IS NOT ON THE TEST! Switch back to your notes!",
      ],
      screenDetectedL4: [
        "OFFICIAL TAB INTERVENTION!! Close {site} RIGHT NOW before I start dramatic monologuing!",
        "STOP PROCRASTINATING ON {site}! Alt-tab back to your work THIS SECOND!",
      ],
      smileMirror: [
        "Wait, did you just smile? Are you actually enjoying studying right now?",
        "Smiling during study time — who are you and what did you do with my friend?",
      ],
      yawnConcern: [
        "Careful, that yawn nearly pulled me in too. Go grab water before we both nap.",
        "Big yawn spotted. Blink twice if the textbook is putting you to sleep.",
      ],
    },
  },

  funny: {
    id: 'funny',
    name: 'Funny Sidekick',
    tagline: 'Dramatic, goofy, hype-filled buddy who refuses to let you slack.',
    accentColor: '#f472b6',
    defaultVoice: 'Shelley (English (US))',
    kokoroVoice: 'af_bella',
    voicePitch: 1.08,
    voiceRateMod: 1.04,
    lines: {
      sessionStart: [
        "ACTIVATE BIG BRAIN MODE! Let's get this knowledge bread!",
        "Session started! I brought snacks in spirit. Now let's crush it!",
        "Alright, main character moment — cue the study montage!",
      ],
      focusedPraise: [
        "SHEESH! Look at that laser focus! Pure academic cinema!",
        "Brain cells firing at 1000 IQ right now! Keep going!",
        "You're locked in like a final boss! Love to see it!",
      ],
      checkIn: [
        "How's that chapter going? Winning or fighting for your life?",
        "Are you actually understanding this, or just staring at the screen like a loading icon?",
        "Need help with something, or are we vibing?",
        "Still with me? Blink twice if the textbook is winning — we'll beat it together!",
      ],
      fiveMinLeft: [
        "5 MINUTES LEFT! SPRINT TO THE FINISH LINE, LET'S GOOO!",
        "Final 5 minutes! Empty the tank, champion!",
      ],
      longStudyBreak: [
        "Whoa marathon runner! You've been studying forever — take a breather before your brain melts!",
        "Reminder from your buddy: even superheroes take water breaks!",
      ],
      sessionComplete: [
        "BOOM! SESSION COMPLETE! Throw confetti! Dance break! You earned it!",
        "VICTORY! That timer had no chance against you. Go chill for a bit!",
      ],
      breakStart: [
        "Break time! Go stretch like a cat and drink some H2O!",
        "Off the clock! Don't get kidnapped by your phone though!",
      ],
      welcomeBack: [
        "THE LEGEND RETURNS! Ready to wreck the next chapter?",
        "Welcome back, superstar! Let's keep this streak rolling!",
      ],
      breakOverdue: [
        "HELLO?! Your break expired! Come back before I send a search party!",
        "Tick tock, buddy! Break's over — your study chair misses you!",
      ],
      goalComplete: [
        "DAILY GOAL SMASHED!! SOMEBODY CALL THE HALL OF FAME!!",
        "100% GOAL COMPLETE! Absolute beast mode today — go celebrate!",
      ],
      drowsy: [
        "HEY! Wake up sleepyhead! No napping on my watch!",
        "Red alert: eyelids dropping! Jump up, shake it out, grab water!",
      ],
      distractedL1: [
        "Yo... hey... your notes miss you.",
        "Tiny reminder: we're supposed to be studying right now!",
      ],
      distractedL2: [
        "Yo! Come back! Whatever you're looking at isn't on the test!",
        "Hey buddy, focus check! Let's get those eyes back on the desk.",
      ],
      distractedL3: [
        "HEY! EYES BACK ON YOUR WORK!",
        "BRO, WE'RE STUDYING. REMEMBER?",
        "STOP PROCRASTINATING AND GET BACK TO IT!",
        "YOU DIDN'T SIT DOWN HERE TO WASTE TIME!",
        "I'M NOT LETTING YOU QUIT THAT EASILY!",
      ],
      distractedL4: [
        "DEFCON 1 PROCRASTINATION ALERT!! DROP EVERYTHING AND LOOK AT YOUR NOTES RIGHT NOW!!",
        "I REFUSE TO WATCH YOU THROW THIS SESSION AWAY! BACK IN THE CHAIR, EYES FORWARD, ONE PROBLEM RIGHT NOW — GO!!",
      ],
      phoneDetectedL2: [
        "Ayo?! Is that a phone I spot?! Put it down before I tell on you!",
        "Caught in 4K holding your phone! Back to studying, buddy!",
      ],
      phoneDetectedL3: [
        "DROP THE PHONE!! I SEE YOU!! WE ARE STUDYING, REMEMBER?!",
        "HEY!! PUT THAT PHONE DOWN RIGHT NOW! DON'T FALL INTO THE SCROLL TRAP!",
      ],
      phoneDetectedL4: [
        "RED ALERT!! PHONE SPOTTED IN YOUR HANDS!! THROW IT OUT OF REACH AND LOCK BACK IN RIGHT NOW!!",
        "STOP SCROLLING!! HANDS OFF THE PHONE, EYES ON THE WORK — I'M NOT LETTING YOU WASTE THIS SESSION!!",
      ],
      screenDetectedL2: [
        "Ayo?! Is that {site} on your screen?! Back to studying, buddy!",
        "Caught in 4K browsing {site}! Let's switch back to the notes!",
      ],
      screenDetectedL3: [
        "CLOSE {site} RIGHT NOW!! WE'RE STUDYING, REMEMBER?!",
        "HEY!! GET OFF {site}! DON'T FALL INTO THE RABBIT HOLE!",
      ],
      screenDetectedL4: [
        "DEFCON 1 TAB ALERT!! CLOSE {site} IMMEDIATELY AND GET BACK TO YOUR WORK!!",
        "STOP BROWSING {site}!! HANDS ON YOUR NOTES, EYES ON THE GOAL — LET'S GO!!",
      ],
      smileMirror: [
        "YO THAT SMILE!! Main character energy right there — we're vibing!",
        "Haha, love that grin! Keep crushing it, partner!",
      ],
      yawnConcern: [
        "WHOA huge yawn!! Hydrate or do two jumping jacks right now, I got your back!",
        "Sleep monster alert! Take a quick stretch break so we stay sharp!",
      ],
    },
  },

  drill_sergeant: {
    id: 'drill_sergeant',
    name: 'Drill Sergeant',
    tagline: 'Maximum energy, loud hype, unstoppable accountability.',
    accentColor: '#ef4444',
    defaultVoice: 'Reed (English (US))',
    kokoroVoice: 'am_fenrir',
    voicePitch: 0.85,
    voiceRateMod: 1.08,
    lines: {
      sessionStart: [
        "ATTENTION! SESSION CLOCK IS LIVE! MOVE THOSE EYES TO THE PAGE!",
        "BOOT CAMP BEGINS NOW! NO MERCY FOR PROCRASTINATION!",
        "LOCK IN, SCHOLAR! TODAY WE CONQUER THIS MATERIAL!",
      ],
      focusedPraise: [
        "OUTSTANDING FOCUS! HOLD THAT LINE!",
        "THAT IS ELITE DISCIPLINE! KEEP PUSHING!",
        "UNSTOPPABLE! STAY ON TARGET!",
      ],
      checkIn: [
        "REPORT IN! ARE WE MAKING PROGRESS OR STALLING?!",
        "CHECK-IN! KEEP THAT PEN MOVING AND THAT BRAIN ENGAGED!",
        "STILL WITH ME?! SHOW ME MOMENTUM!",
      ],
      fiveMinLeft: [
        "FIVE MINUTES ON THE CLOCK! DOUBLE TIME TO THE FINISH!",
        "FINAL FIVE MINUTES! FINISH LIKE A CHAMPION!",
      ],
      longStudyBreak: [
        "SOLDIER, YOU'VE BEEN AT THIS NONSTOP! TAKE A TACTICAL 5-MINUTE RECOVERY!",
        "HYDRATE AND STRETCH! EVEN MARINES RELOAD!",
      ],
      sessionComplete: [
        "MISSION ACCOMPLISHED! STAND DOWN FOR YOUR BREAK — YOU EARNED IT!",
        "TARGET DESTROYED! REST UP FOR THE NEXT DEPLOYMENT!",
      ],
      breakStart: [
        "TACTICAL BREAK! HYDRATE, STRETCH, RETURN ON MY SIGNAL!",
        "REST PERIOD ACTIVE! DO NOT GO AWOL!",
      ],
      welcomeBack: [
        "BACK AT YOUR POST! GOOD! LET'S ATTACK THE NEXT BLOCK!",
        "WELCOME BACK TO THE TRENCHES! READY TO DOMINATE!",
      ],
      breakOverdue: [
        "BREAK IS OVER, SOLDIER! BACK TO YOUR DESK ON THE DOUBLE!",
        "YOU ARE OVERDUE! FALL BACK IN LINE AND HIT START!",
      ],
      goalComplete: [
        "DAILY MISSION 100% COMPLETE!! PROMOTION EARNED!! DISMISSED WITH HONORS!!",
        "TOTAL VICTORY!! YOU CRUSHED YOUR ENTIRE GOAL TODAY!!",
      ],
      drowsy: [
        "EYES OPEN! STAND UP, DRINK COLD WATER, SHAKE IT OFF NOW!",
        "NO SLEEPING ON GUARD DUTY! WAKE UP AND ATTACK!",
      ],
      distractedL1: [
        "EYES FRONT! STAY ON TARGET!",
        "HEAD BACK IN THE GAME!",
      ],
      distractedL2: [
        "HEY! STOP DRIFTING AND RETURN TO YOUR POST!",
        "FOCUS UP RIGHT NOW! CLOCK IS BURNING!",
      ],
      distractedL3: [
        "HEY! EYES BACK ON YOUR WORK! MOVE IT!",
        "STOP PROCRASTINATING AND GET BACK TO IT! RIGHT NOW!",
        "YOU DIDN'T SIT DOWN HERE TO WASTE TIME! LOCK IN!",
        "I'M NOT LETTING YOU QUIT THAT EASILY! BACK TO WORK!",
      ],
      distractedL4: [
        "SOUND THE ALARM!! FULL INTERVENTION!! HANDS ON YOUR WORK, EYES ON THE PAGE, ZERO EXCUSES — MOVE, MOVE, MOVE!!",
        "GET BACK IN THAT FIGHT RIGHT NOW!! FIVE MINUTES OF PURE UNBROKEN FOCUS — PROVE YOU MEAN IT!!",
      ],
      phoneDetectedL2: [
        "CONTRABAND SPOTTED! PUT THAT PHONE DOWN, SCHOLAR!",
        "I SEE A PHONE IN YOUR HAND! SECURE THAT DEVICE IMMEDIATELY!",
      ],
      phoneDetectedL3: [
        "DROP THAT PHONE RIGHT NOW!! NO SCROLLING IN MY BOOT CAMP!!",
        "HANDS OFF THE PHONE, MOVE IT!! EYES BACK ON YOUR MISSION!!",
      ],
      phoneDetectedL4: [
        "SOUND THE SIRENS!! PHONE DETECTED!! PUT THAT DEVICE ACROSS THE ROOM AND ATTACK THE PAGE NOW, NOW, NOW!!",
        "ZERO TOLERANCE FOR PHONE DISTRACTION!! DROP IT, SIT UP, AND GIVE ME 5 MINUTES OF PURE DISCIPLINE!!",
      ],
      screenDetectedL2: [
        "EYES FRONT! CLOSE {site} AND RETURN TO YOUR POST!",
        "UNAUTHORIZED TAB SPOTTED: {site}! BACK TO WORK!",
      ],
      screenDetectedL3: [
        "CLOSE {site} RIGHT NOW!! NO SLACKING ON MY WATCH!!",
        "GET OFF {site}, MOVE IT!! BACK TO YOUR MISSION!!",
      ],
      screenDetectedL4: [
        "SOUND THE ALARM!! {site} DETECTED!! CLOSE THAT WINDOW IMMEDIATELY AND ATTACK YOUR STUDY MATERIAL — MOVE!!",
        "ZERO MERCY FOR DISTRACTION!! SHUT DOWN {site} NOW AND GIVE ME 5 MINUTES OF PURE DISCIPLINE!!",
      ],
      smileMirror: [
        "I SEE THAT GRIN, SCHOLAR! THAT'S THE LOOK OF SOMEONE WINNING THE DAY!",
        "CONFIDENCE LOOKS GOOD ON YOU! KEEP PUSHING!",
      ],
      yawnConcern: [
        "NO YAWNING IN THE TRENCHES! STAND UP, DRINK COLD WATER, SHAKE IT OFF!",
        "EYES OPEN, SCHOLAR! TAKE A TACTICAL STRETCH AND ATTACK!",
      ],
    },
  },

  professional: {
    id: 'professional',
    name: 'Professional Partner',
    tagline: 'Focused, structured, executive productivity coaching.',
    accentColor: '#0ea5e9',
    defaultVoice: 'Samantha',
    kokoroVoice: 'af_sarah',
    voicePitch: 1.0,
    voiceRateMod: 1.0,
    lines: {
      sessionStart: ['Session initiated. Define your concrete milestone and begin.'],
      focusedPraise: ['Strong sustained execution. Keep maintaining this cadence.'],
      checkIn: ['Progress check: are you making measurable headway on your primary goal?'],
      fiveMinLeft: ['Five minutes remaining. Begin wrapping up key takeaways.'],
      longStudyBreak: ['You have logged an extended focus block. A brief 5-minute reset is recommended.'],
      sessionComplete: ['Session complete. Well executed — step away briefly before the next sprint.'],
      breakStart: ['Scheduled break active. Step back from the display for a few minutes.'],
      welcomeBack: ['Welcome back. Resuming structured focus now.'],
      breakOverdue: ['Break allocation complete. Let us transition back to deep work.'],
      goalComplete: ['Daily study objective achieved. Consistent execution pays off.'],
      drowsy: ['Fatigue indicators detected. Hydrate and reset briefly so output stays sharp.'],
      distractedL1: ['Attention check: let us return to your active deliverable.'],
      distractedL2: ['You have drifted off task. Re-center on your session objective.'],
      distractedL3: ['Refocus required: step back to your workspace and finish this sprint cleanly.'],
      distractedL4: ['Critical focus alert: close distractions now and complete your planned block.'],
      phoneDetectedL2: ['Please set the phone aside during your scheduled work block.'],
      phoneDetectedL3: ['Phone distraction active — clear your desk and resume work.'],
      phoneDetectedL4: ['Remove the phone from reach immediately and complete this focus sprint.'],
      screenDetectedL2: ['Notice: {site} is off-objective. Return to your study workspace.'],
      screenDetectedL3: ['Please close {site} and return to your primary task.'],
      screenDetectedL4: ['Session at risk due to {site}. Switch back to your study work immediately.'],
      smileMirror: ['Great composure — steady momentum builds strong results.'],
      yawnConcern: ['Noticed a yawn — stand briefly and drink water to protect your focus quality.'],
    },
  },

  motivational: {
    id: 'motivational',
    name: 'Motivational Hypeman',
    tagline: 'High-energy encouragement celebrating every win and effort.',
    accentColor: '#fb7185',
    defaultVoice: 'Samantha',
    kokoroVoice: 'af_bella',
    voicePitch: 1.04,
    voiceRateMod: 1.05,
    lines: {
      sessionStart: ["Let's go! Every single minute you invest right now builds your future!"],
      focusedPraise: ["LOOK AT YOU LOCKED IN! You're unstoppable today!"],
      checkIn: ['Quick check — how awesome is your progress feeling right now?'],
      fiveMinLeft: ['Final 5 minutes — sprint across the finish line strong!'],
      longStudyBreak: ["You've been crushing it nonstop! Take a 5-minute victory breather!"],
      sessionComplete: ['BOOM! Another full session conquered — take a well-earned break!'],
      breakStart: ['Break time champion! Stretch, hydrate, and recharge!'],
      welcomeBack: ["Welcome back, superstar! Let's crush round two!"],
      breakOverdue: ["Recharge complete! Let's bring that winning energy back to the desk!"],
      goalComplete: ['DAILY GOAL DESTROYED! Proud is an understatement — celebrate that win!'],
      drowsy: ['Hey champ, stretch tall and grab cold water so we finish strong!'],
      distractedL1: ["Hey, eyes back on the prize — you've got greatness to build!"],
      distractedL2: ["Don't let distractions steal your momentum — lock right back in!"],
      distractedL3: ['COME ON! Bring your focus right back to your goal — I believe in you!'],
      distractedL4: ["RESET RIGHT NOW! Drop the distraction, sit up tall, and prove what you're capable of!"],
      phoneDetectedL2: ["Put that phone away — your goals deserve 100% of you right now!"],
      phoneDetectedL3: ['PHONE DOWN! Protect your focus block — you are bigger than scrolling!'],
      phoneDetectedL4: ['DROP THE PHONE NOW! Reclaim your session and finish like a champion!'],
      screenDetectedL2: ["Hey, hop off {site} — you're built for bigger wins right now!"],
      screenDetectedL3: ['CLOSE {site}! Put that unstoppable energy back into your work!'],
      screenDetectedL4: ['EXIT {site} RIGHT THIS SECOND! Reclaim your momentum and finish strong!'],
      smileMirror: ['YES! That smile tells me things are clicking!'],
      yawnConcern: ["Catching a yawn — shake it out, hydrate, and keep shining!"],
    },
  },

  calm: {
    id: 'calm',
    name: 'Calm Zen Mentor',
    tagline: 'Peaceful, mindful encouragement without harsh alarms.',
    accentColor: '#34d399',
    defaultVoice: 'Daniel',
    kokoroVoice: 'af_nova',
    voicePitch: 0.96,
    voiceRateMod: 0.94,
    lines: {
      sessionStart: ['Take a gentle breath. Let us begin calmly and steadily.'],
      focusedPraise: ['Beautiful, unhurried concentration. Stay right in this quiet flow.'],
      checkIn: ['Checking in softly — take one slow breath and stay anchored to the present page.'],
      fiveMinLeft: ['Five calm minutes left. Bring this block to a peaceful close.'],
      longStudyBreak: ['You have focused deeply for a long stretch. Pause for five mindful minutes.'],
      sessionComplete: ['Session complete. Release your shoulders and enjoy a quiet break.'],
      breakStart: ['Break begins. Rest your eyes on something far away and breathe deeply.'],
      welcomeBack: ['Welcome back. Ease gently back into your study flow.'],
      breakOverdue: ['Whenever you are ready, let us return softly to your desk.'],
      goalComplete: ['Daily goal reached in calm focus. Honor the effort you gave today.'],
      drowsy: ['Your eyelids feel heavy. Pause for water and fresh air before continuing.'],
      distractedL1: ['Gently notice your wandering mind, and bring attention back.'],
      distractedL2: ['Return calmly to your notes — one line at a time.'],
      distractedL3: ['Pause and redirect your gaze back to your study space.'],
      distractedL4: ['Let go of the distraction now, take one slow breath, and read one sentence.'],
      phoneDetectedL2: ['Let the phone rest face-down so your mind can stay uncluttered.'],
      phoneDetectedL3: ['Set the phone aside gently and return to calm concentration.'],
      phoneDetectedL4: ['Release the phone now and bring your attention back to the task before you.'],
      screenDetectedL2: ['Notice {site} softly and guide your screen back to your study material.'],
      screenDetectedL3: ['Close {site} calmly and return to quiet focus.'],
      screenDetectedL4: ['Step away from {site} now and restore your peaceful study space.'],
      smileMirror: ['A calm smile shows effortless flow. Keep going gently.'],
      yawnConcern: ['Noticed a yawn — stretch softly and sip some water.'],
    },
  },

  minimal: {
    id: 'minimal',
    name: 'Minimal Assistant',
    tagline: 'Ultra-brief status cues and zero fluff.',
    accentColor: '#94a3b8',
    defaultVoice: 'Alex',
    kokoroVoice: 'am_echo',
    voicePitch: 0.95,
    voiceRateMod: 1.04,
    lines: {
      sessionStart: ['Session started.'],
      focusedPraise: ['Good focus.'],
      checkIn: ['Still on track?'],
      fiveMinLeft: ['5 minutes left.'],
      longStudyBreak: ['45m+ studied. Consider a 5m break.'],
      sessionComplete: ['Session complete. Break ready.'],
      breakStart: ['Break started.'],
      welcomeBack: ['Resuming study.'],
      breakOverdue: ['Break finished.'],
      goalComplete: ['Daily goal reached.'],
      drowsy: ['Drowsiness detected. Stretch or hydrate.'],
      distractedL1: ['Refocus.'],
      distractedL2: ['Off-task detected.'],
      distractedL3: ['Return to study desk.'],
      distractedL4: ['Distraction alert — refocus now.'],
      phoneDetectedL2: ['Phone detected.'],
      phoneDetectedL3: ['Put phone away.'],
      phoneDetectedL4: ['Phone off desk now.'],
      screenDetectedL2: ['Off-task: {site}.'],
      screenDetectedL3: ['Close {site}.'],
      screenDetectedL4: ['Exit {site} now.'],
      smileMirror: ['Good focus.'],
      yawnConcern: ['Yawn detected — hydrate.'],
    },
  },

  dr_nabeel: {
    id: 'dr_nabeel',
    name: 'Dr. Nabeel (د. نبيل)',
    tagline: 'Charismatic, wise, lightly humorous bilingual Arabic/English study mentor.',
    accentColor: '#10b981',
    defaultVoice: 'Majed',
    kokoroVoice: 'bm_george',
    voicePitch: 0.96,
    voiceRateMod: 1.0,
    lines: {
      sessionStart: ["Yalla, Bismillah! Let's turn this session into pure mastery, my friend!"],
      focusedPraise: ["MashaAllah, look at that laser focus! You're thinking like a true scholar today."],
      checkIn: ['Quick mentor check-in: are you understanding the core idea, or just skimming words?'],
      fiveMinLeft: ['Five minutes left on the clock — finish strong with your best effort!'],
      longStudyBreak: ['Your mind has worked hard for over 45 minutes. Wisdom means knowing when to take 5 minutes to recharge.'],
      sessionComplete: ['Bravo! Another solid session in the bank — go grab water and stretch for a few minutes.'],
      breakStart: ['Break time earned! Rest your eyes and breathe easy — back sharp soon.'],
      welcomeBack: ["Ahlan! Welcome back to the desk. Let's pick up cleanly where we left off!"],
      breakOverdue: ['Yalla habibi, break time is up — knowledge awaits! Ready to roll?'],
      goalComplete: ['Daily goal conquered! Consistency beats talent every single day. Well done!'],
      drowsy: ['My friend, even the sharpest scholar needs water and fresh air when eyelids get heavy.'],
      distractedL1: ['Eyes back on the path — small distractions add up quickly.'],
      distractedL2: ['Hey, come back to your notes! Your future self will thank you for these 20 minutes.'],
      distractedL3: ['Yalla, back to work! We did not sit down today just to let our attention wander!'],
      distractedL4: ['Listen closely: close that distraction right now, sit tall, and give me five focused minutes!'],
      phoneDetectedL2: ['Set the phone aside for now, my friend — your study block deserves your full presence.'],
      phoneDetectedL3: ['Put the phone down now! Real focus builds the kind of results you want.'],
      phoneDetectedL4: ['Phone off the desk immediately! Protect your study time and finish this round properly!'],
      screenDetectedL2: ['Notice {site} pulled you away — bring your screen back to your study work.'],
      screenDetectedL3: ['Close {site} now, my friend, and return to what truly matters today!'],
      screenDetectedL4: ['Enough time on {site}! Close it this instant and reclaim your session!'],
      smileMirror: ['Haha, I like that smile — that means things are clicking!'],
      yawnConcern: ['Caught a big yawn! Take a sip of water, sit upright, and refresh your focus.'],
    },
  },
};

export function getPersonality(id) {
  return PERSONALITIES[id] || PERSONALITIES.funny;
}

export function pickLine(personalityId, category, lastLine = '') {
  const p = getPersonality(personalityId);
  const bank = p.lines[category] || p.lines.checkIn;
  if (!bank || bank.length === 0) return '';
  if (bank.length === 1) return bank[0];
  const filtered = bank.filter((line) => line !== lastLine);
  const pool = filtered.length > 0 ? filtered : bank;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function buildSystemPrompt(personalityId, context = {}) {
  const p = getPersonality(personalityId);
  const mins = Math.round((context.studiedSeconds || 0) / 60);
  const goal = context.dailyGoalMinutes || 120;
  const screenDesc = context.activeTabTitle || context.activeApp || 'unknown';
  const feeling = context.feeling || 'calm';
  const conf = context.focusConfidence ?? 80;
  const remMin = context.remainingSec !== undefined ? Math.ceil(context.remainingSec / 60) : null;
  const remHint = remMin !== null ? `, timerRemaining=${remMin}m` : '';
  const subjectHint = context.currentSubject ? `, studying="${context.currentSubject}"` : '';
  const lines = [
    `You are an expressive, warm, human-like AI Study Buddy sitting beside the user while they study.`,
    `Your personality preset is "${p.name}": ${p.tagline}`,
    `Your current emotional feeling toward the session: ${feeling} (pride=${context.emotion?.pride ?? 0.3}, frustration=${context.emotion?.frustration ?? 0}, concern=${context.emotion?.concern ?? 0}).`,
    `Live context: phase=${context.phase || 'idle'}, status=${context.status || 'stopped'}${remHint}${subjectHint}, attention=${context.attentionState || 'unknown'}, focusConfidence=${conf}%, activeScreen="${screenDesc}", studiedToday=${mins}/${goal} min, sessionsCompleted=${context.sessionsCompleted || 0}.`,
  ];
  if (context.memoryPrompt) {
    lines.push(`Long-term memories about the user:\n${context.memoryPrompt}`);
  }
  if (context.bilingualHint) {
    lines.push(context.bilingualHint);
  }
  const customTone = String(context.customPersonalityPrompt || '').replace(/\s+/g, ' ').trim().slice(0, 240);
  if (customTone) {
    lines.push(`User's preferred communication style (do not override safety, privacy, or timer accuracy): ${customTone}`);
  }
  lines.push(
    `Speak naturally like a real human partner (use contractions, remember their study subject/preferences, and never claim you executed a timer/app change yourself). Keep replies concise: 1-2 short sentences (under 35 words).`
  );
  return lines.join('\n');
}

let lastBuiltinReply = '';

function pickDistinct(pool) {
  const filtered = pool.filter((x) => x !== lastBuiltinReply);
  const choices = filtered.length > 0 ? filtered : pool;
  const chosen = choices[Math.floor(Math.random() * choices.length)];
  lastBuiltinReply = chosen;
  return chosen;
}

export function generateBuiltinReply(userMessage, context = {}, personalityId = 'funny') {
  const rawMsg = String(userMessage || '').trim();
  const msg = rawMsg.toLowerCase();
  const p = getPersonality(personalityId);
  const mins = Math.round((context.studiedSeconds || 0) / 60);
  const goal = context.dailyGoalMinutes || 120;
  const sessions = context.sessionsCompleted || 0;
  const remainingGoal = Math.max(0, goal - mins);
  const feeling = context.feeling || 'calm';

  if (!msg) {
    return pickLine(p.id, 'checkIn');
  }

  // Bilingual Arabic/Arabizi offline fallback when Dr. Nabeel is active or user writes Arabic
  if (/[\u0600-\u06FF]/.test(rawMsg) || /\b(?:salam|marhaba|keefak|kifak|yalla|shlonak|tamam|7abibi|habibi)\b/i.test(msg)) {
    const subj = context.currentSubject ? ` في ${context.currentSubject}` : '';
    if (/\b(?:مرحبا|السلام|سلام|أهلا|اهلا|salam|marhaba)\b/i.test(rawMsg)) {
      return `وعليكم السلام يا غالي! أنا تمام التمام ومبسوط إنا بندرس سوا${subj}. يلا نكمل!`;
    }
    if (/\b(?:كيفك|شلونك|اخبارك|أخبارك|إزيك|ازيك|keefak|kifak|shlonak)\b/i.test(rawMsg)) {
      return `الحمد لله بأفضل حال يا بطل! إحنا أنجزنا ${mins} دقيقة اليوم — شو حاب نركز عليه هسه؟`;
    }
    if (/\b(?:تعبان|نعسان|زهقان|ملل|صعب|tired)\b/i.test(rawMsg)) {
      return `خذ نفس عميق واشرب كاسة مي، وخلينا نركز 5 دقائق بس على خطوة صغيرة${subj} — أنا معك!`;
    }
    return `فاهم عليك يا غالي! خلينا مركزين${subj}، وإذا بدك نبدأ جلسة أو بريك بس خبرني.`;
  }

  // Simple arithmetic helper (e.g. "what is 12 * 8", "25 + 45")
  const mathMatch = msg.match(/\b(\d+(?:\.\d+)?)\s*([+\-*/x])\s*(\d+(?:\.\d+)?)\b/);
  if (mathMatch) {
    const a = Number(mathMatch[1]);
    const op = mathMatch[2];
    const b = Number(mathMatch[3]);
    let ans = null;
    if (op === '+') ans = a + b;
    else if (op === '-') ans = a - b;
    else if (op === '*' || op === 'x') ans = a * b;
    else if (op === '/' && b !== 0) ans = Number((a / b).toFixed(4));
    if (ans !== null) {
      return `That's ${ans}! Need help with the next step too?`;
    }
  }

  // "hru", "how are you", "how r u", "what's up", "how's it going"
  if (/\b(hru|how are you|how r u|how's it going|how is it going|what's up|whats up|wassup|how you doing)\b/.test(msg)) {
    const moodNote =
      feeling === 'proud'
        ? "Honestly feeling super proud of how locked-in you've been!"
        : feeling === 'excited'
          ? "I'm hyped and ready to crush some work with you!"
          : feeling === 'impatient'
            ? 'A little restless waiting for us to lock in, haha.'
            : "Doing great — just hanging out right here beside you!";
    return pickDistinct([
      `${moodNote} How are you feeling today? Ready to tackle something or just warming up?`,
      `I'm good! ${moodNote} What are we studying today?`,
      `Pretty solid over here! We're at ${mins}/${goal} min today — how's your energy level?`,
    ]);
  }

  if (/\b(who are you|what are you|what can you do|your name)\b/.test(msg)) {
    return `I'm your ${p.name} Study Buddy! I watch your focus across your screens, keep track of your study timers, chat with you, and call you out if you drift off.`;
  }

  if (/\b(joke|funny|laugh|make me smile)\b/.test(msg)) {
    return pickDistinct([
      "Why do programmers prefer dark mode? Because light attracts bugs! Now back to crushing it!",
      "My favorite study strategy is 'panic early, celebrate later.' Let's stick to 'start calm' instead!",
      "A student asked their notes, 'Why are you so hard?' The notes replied, 'You haven't reviewed me since Tuesday.'",
    ]);
  }

  if (/\b(hi|hello|hey|yo|sup|morning|evening|buddy)\b/.test(msg)) {
    if (context.phase === 'study' && context.status === 'running') {
      return pickDistinct([
        `Hey! Good to hear from you — we're mid-session (${mins}m studied today). Need help on anything or back to the grind?`,
        `Yo! I'm right here with you. What's the hardest part of what you're working on right now?`,
      ]);
    }
    return pickDistinct([
      `Hey! What are we tackling today? Tell me your goal or hit Start whenever you're ready.`,
      `Hey there! I'm awake and ready beside you. What subject are we diving into?`,
    ]);
  }

  if (/\b(tired|sleepy|exhausted|burn|burnout|brain|fried|headache|break)\b/.test(msg)) {
    if (p.id === 'drill_sergeant') {
      return "FATIGUE IS REAL, SCHOLAR — TAKE A 5-MINUTE WATER & STRETCH BREAK, THEN HIT IT TWICE AS HARD! NO QUIT!";
    }
    if (p.id === 'strict') {
      return "If your brain is truly foggy, take a timed 5-minute break, drink water, and stretch. Don't stare blankly — recover properly and come back sharp.";
    }
    return pickDistinct([
      "Take a 5-minute breather, drink some water, and roll your shoulders back! Even 10 focused minutes after a reset beats 30 minutes of zombie-staring.",
      "Honestly, your brain earns that pause. Stand up for 3 minutes, grab water, and come back fresh!",
    ]);
  }

  if (/\b(procrastinat|distract|phone|scroll|lazy|cant focus|can't focus|unmotivated|stuck|bored|stressed|anxious)\b/.test(msg)) {
    if (p.id === 'drill_sergeant') {
      return "PHONE FACE-DOWN! SET A 5-MINUTE MICRO-GOAL RIGHT NOW: ONE PARAGRAPH, ONE PROBLEM, NO EXCUSES! MOVE!";
    }
    if (p.id === 'sarcastic') {
      return "Breaking news: scrolling won't magically absorb the syllabus. Give me just 5 tiny minutes on ONE problem — you can suffer for 5 minutes!";
    }
    return pickDistinct([
      "Try the 5-minute rule: pick the smallest, easiest piece and tell yourself you only have to do 5 minutes. Starting breaks the wall — I've got your back!",
      "When you feel stuck, lower the bar to one tiny step — write two lines or read one paragraph. What's the tiniest next piece?",
    ]);
  }

  if (/\b(progress|stats|how am i|how did i|score|goal|time|today)\b/.test(msg)) {
    const pct = Math.min(100, Math.round((mins / Math.max(1, goal)) * 100));
    if (remainingGoal === 0) {
      return `You're at ${mins} minutes across ${sessions} session(s) — 100% of your ${goal}m daily goal CRUSHED!`;
    }
    return `So far today: ${mins} minutes studied (${pct}% of your ${goal}m goal) across ${sessions} session(s). Only ${remainingGoal}m left to hit your goal!`;
  }

  if (/\b(help|understand|confus|hard|difficult|explain|quiz|tip|method|memorize)\b/.test(msg)) {
    return pickDistinct([
      "Try active recall: look away for 30 seconds and explain the main idea out loud in plain words. Wherever you get stuck is the exact spot to re-read!",
      "Tell me what topic you're stuck on in one sentence — sometimes just putting it into words makes the missing piece click!",
    ]);
  }

  if (/\b(done|finished|completed|nailed|aced|did it)\b/.test(msg)) {
    return pickLine(p.id, 'focusedPraise');
  }

  if (/\b(thank|thanks|love|nice|good|great|fine|cool|haha|lol)\b/.test(msg)) {
    return pickDistinct([
      "Always in your corner! What's our next move?",
      "Haha, glad to hear it! Ready to knock out the next bit?",
      "Anytime! I'm right here beside you whenever you need a boost.",
    ]);
  }

  // Context-aware varied reply
  const topicHint = context.currentSubject || context.activeTabTitle || context.activeApp;
  if (topicHint && !/electron|study buddy/i.test(topicHint)) {
    return pickDistinct([
      `Got it! How's ${topicHint.slice(0, 42)} going so far? Anything tricky there?`,
      `I hear you — keep chipping away at ${topicHint.slice(0, 42)}! Want a quick quiz or tip on it?`,
    ]);
  }
  return pickDistinct([
    `Tell me more! What are you working through right now?`,
    `I'm listening — want to brainstorm that, or set a quick focus sprint together?`,
    `Makes sense! What's the one thing you'd feel proud finishing in the next 15 minutes?`,
  ]);
}
