export const CODING_PROBLEMS_PART1 = [
  {
    id: 'prob_001',
    title: 'Chai Stall Total Bill',
    difficulty: 'Easy',
    category: 'Basics',
    fnName: 'chaiBillWithTip',
    prompt: 'A roadside stall charges pricePerCup rupees for each cup of masala chai. Given integers cups, pricePerCup, and an extra integer tip, return the total bill amount.',
    examples: [
      { input: '4, 15, 10', output: '70' },
      { input: '0, 20, 5', output: '5' }
    ],
    starterPy: 'def chaiBillWithTip(cups, pricePerCup, tip):\n    # Return total bill\n    pass\n',
    starterJs: 'function chaiBillWithTip(cups, pricePerCup, tip) {\n  // Return total bill\n}\n',
    tests: [
      { args: [4, 15, 10], expected: 70 },
      { args: [0, 20, 5], expected: 5 },
      { args: [12, 12, 0], expected: 144 }
    ]
  },
  {
    id: 'prob_002',
    title: 'Clamp Battery Reading',
    difficulty: 'Easy',
    category: 'Basics',
    fnName: 'clampBatteryLevel',
    prompt: 'A noisy sensor reports an integer battery percentage that may drift below 0 or above 100. Return the reading clamped to the inclusive range 0 to 100.',
    examples: [
      { input: '112', output: '100' },
      { input: '-7', output: '0' }
    ],
    starterPy: 'def clampBatteryLevel(percent):\n    # Return clamped integer in [0, 100]\n    pass\n',
    starterJs: 'function clampBatteryLevel(percent) {\n  // Return clamped integer in [0, 100]\n}\n',
    tests: [
      { args: [112], expected: 100 },
      { args: [-7], expected: 0 },
      { args: [64], expected: 64 },
      { args: [0], expected: 0 }
    ]
  },
  {
    id: 'prob_003',
    title: 'City Bus Concession Fare',
    difficulty: 'Easy',
    category: 'Basics',
    fnName: 'busFareByAge',
    prompt: 'Given integer age and integer baseFare, children strictly under 12 ride free (0), seniors aged 60 or older pay the integer half (floor of baseFare / 2), and everyone else pays baseFare. Return the final fare.',
    examples: [
      { input: '8, 40', output: '0' },
      { input: '65, 45', output: '22' }
    ],
    starterPy: 'def busFareByAge(age, baseFare):\n    # Return final integer fare\n    pass\n',
    starterJs: 'function busFareByAge(age, baseFare) {\n  // Return final integer fare\n}\n',
    tests: [
      { args: [8, 40], expected: 0 },
      { args: [12, 40], expected: 40 },
      { args: [65, 45], expected: 22 },
      { args: [60, 30], expected: 15 }
    ]
  },
  {
    id: 'prob_004',
    title: 'Weather Tag From Celsius',
    difficulty: 'Easy',
    category: 'Basics',
    fnName: 'celsiusToLabel',
    prompt: 'Given an integer temperature tempC in Celsius, return "Cold" if tempC < 15, "Pleasant" if 15 <= tempC <= 28, or "Hot" if tempC > 28.',
    examples: [
      { input: '14', output: '"Cold"' },
      { input: '22', output: '"Pleasant"' }
    ],
    starterPy: 'def celsiusToLabel(tempC):\n    # Return "Cold", "Pleasant", or "Hot"\n    pass\n',
    starterJs: 'function celsiusToLabel(tempC) {\n  // Return "Cold", "Pleasant", or "Hot"\n}\n',
    tests: [
      { args: [14], expected: 'Cold' },
      { args: [15], expected: 'Pleasant' },
      { args: [28], expected: 'Pleasant' },
      { args: [35], expected: 'Hot' }
    ]
  },
  {
    id: 'prob_005',
    title: 'Minutes to 24h Clock',
    difficulty: 'Easy',
    category: 'Basics',
    fnName: 'minutesToClockString',
    prompt: 'Given an integer minutes elapsed since midnight (0 <= minutes < 1440), return the 24-hour clock string formatted as "HH:MM" with leading zeros.',
    examples: [
      { input: '65', output: '"01:05"' },
      { input: '0', output: '"00:00"' }
    ],
    starterPy: 'def minutesToClockString(minutes):\n    # Return "HH:MM" string\n    pass\n',
    starterJs: 'function minutesToClockString(minutes) {\n  // Return "HH:MM" string\n}\n',
    tests: [
      { args: [65], expected: '01:05' },
      { args: [0], expected: '00:00' },
      { args: [755], expected: '12:35' },
      { args: [1439], expected: '23:59' }
    ]
  },
  {
    id: 'prob_006',
    title: 'Swap First and Last Seat',
    difficulty: 'Easy',
    category: 'Basics',
    fnName: 'swapEndsOfList',
    prompt: 'Given an array items, return a new array with the first and last elements swapped. If items has fewer than 2 elements, return a copy unchanged.',
    examples: [
      { input: '[10, 20, 30, 40]', output: '[40, 20, 30, 10]' },
      { input: '[7]', output: '[7]' }
    ],
    starterPy: 'def swapEndsOfList(items):\n    # Return new list with ends swapped\n    pass\n',
    starterJs: 'function swapEndsOfList(items) {\n  // Return new array with ends swapped\n}\n',
    tests: [
      { args: [[10, 20, 30, 40]], expected: [40, 20, 30, 10] },
      { args: [[7]], expected: [7] },
      { args: [[]], expected: [] },
      { args: [['a', 'b']], expected: ['b', 'a'] }
    ]
  },
  {
    id: 'prob_007',
    title: 'Count Vowels in Note',
    difficulty: 'Easy',
    category: 'Strings',
    fnName: 'countVowelsInNote',
    prompt: 'Given a string text, count and return how many characters are English vowels (a, e, i, o, u), ignoring letter case.',
    examples: [
      { input: '"namaste"', output: '3' },
      { input: '"rhythm"', output: '0' }
    ],
    starterPy: 'def countVowelsInNote(text):\n    # Return vowel count\n    pass\n',
    starterJs: 'function countVowelsInNote(text) {\n  // Return vowel count\n}\n',
    tests: [
      { args: ['namaste'], expected: 3 },
      { args: ['rhythm'], expected: 0 },
      { args: ['SkillSaathi'], expected: 4 },
      { args: ['AEIOU'], expected: 5 }
    ]
  },
  {
    id: 'prob_008',
    title: 'Mask Phone Number',
    difficulty: 'Easy',
    category: 'Strings',
    fnName: 'maskPhoneDigits',
    prompt: 'Given a string digits with length at least 4, return a new string where every character except the final 4 is replaced with "*".',
    examples: [
      { input: '"9876543210"', output: '"******3210"' },
      { input: '"4321"', output: '"4321"' }
    ],
    starterPy: 'def maskPhoneDigits(digits):\n    # Return masked phone string\n    pass\n',
    starterJs: 'function maskPhoneDigits(digits) {\n  // Return masked phone string\n}\n',
    tests: [
      { args: ['9876543210'], expected: '******3210' },
      { args: ['4321'], expected: '4321' },
      { args: ['12345'], expected: '*2345' }
    ]
  },
  {
    id: 'prob_009',
    title: 'Build Article URL Slug',
    difficulty: 'Easy',
    category: 'Strings',
    fnName: 'makeSlugFromTitle',
    prompt: 'Given a title string containing letters and spaces, trim outer whitespace, convert all letters to lowercase, and replace each run of spaces with a single "-".',
    examples: [
      { input: '"  Learn   Python Fast "', output: '"learn-python-fast"' }
    ],
    starterPy: 'def makeSlugFromTitle(title):\n    # Return lowercase hyphen-separated slug\n    pass\n',
    starterJs: 'function makeSlugFromTitle(title) {\n  // Return lowercase hyphen-separated slug\n}\n',
    tests: [
      { args: ['  Learn   Python Fast '], expected: 'learn-python-fast' },
      { args: ['Hello World'], expected: 'hello-world' },
      { args: ['Single'], expected: 'single' }
    ]
  },
  {
    id: 'prob_010',
    title: 'Extract Uppercase Initials',
    difficulty: 'Easy',
    category: 'Strings',
    fnName: 'initialsFromFullName',
    prompt: 'Given a string fullName made of space-separated words (possibly with extra spaces), return the first letter of each word in uppercase joined into one string.',
    examples: [
      { input: '"asha devi rao"', output: '"ADR"' }
    ],
    starterPy: 'def initialsFromFullName(fullName):\n    # Return uppercase initials\n    pass\n',
    starterJs: 'function initialsFromFullName(fullName) {\n  // Return uppercase initials\n}\n',
    tests: [
      { args: ['asha devi rao'], expected: 'ADR' },
      { args: ['  Vikram   Seth '], expected: 'VS' },
      { args: ['Meera'], expected: 'M' }
    ]
  },
  {
    id: 'prob_011',
    title: 'Case-Insensitive Mirror Word',
    difficulty: 'Easy',
    category: 'Strings',
    fnName: 'isMirrorWord',
    prompt: 'Given a string word, return true if it reads the same forwards and backwards ignoring letter case, and false otherwise.',
    examples: [
      { input: '"Naman"', output: 'true' },
      { input: '"chai"', output: 'false' }
    ],
    starterPy: 'def isMirrorWord(word):\n    # Return True or False\n    pass\n',
    starterJs: 'function isMirrorWord(word) {\n  // Return true or false\n}\n',
    tests: [
      { args: ['Naman'], expected: true },
      { args: ['chai'], expected: false },
      { args: ['malayalam'], expected: true },
      { args: ['a'], expected: true }
    ]
  },
  {
    id: 'prob_012',
    title: 'Expand Short Ticket Code',
    difficulty: 'Easy',
    category: 'Strings',
    fnName: 'expandShortCode',
    prompt: 'Given a string code consisting of alternating characters and single digits ("1" to "9"), repeat each character by the digit immediately following it and return the expanded string.',
    examples: [
      { input: '"a3b2c1"', output: '"aaabbc"' }
    ],
    starterPy: 'def expandShortCode(code):\n    # Return expanded string\n    pass\n',
    starterJs: 'function expandShortCode(code) {\n  // Return expanded string\n}\n',
    tests: [
      { args: ['a3b2c1'], expected: 'aaabbc' },
      { args: ['x5'], expected: 'xxxxx' },
      { args: [''], expected: '' }
    ]
  },
  {
    id: 'prob_013',
    title: 'Rainiest Day Index',
    difficulty: 'Easy',
    category: 'Arrays',
    fnName: 'rainiestDayIndex',
    prompt: 'Given a non-empty array of integer rainfall measurements rainfall, return the 0-based index of the highest measurement. If there is a tie, return the earliest index.',
    examples: [
      { input: '[12, 45, 30, 45]', output: '1' }
    ],
    starterPy: 'def rainiestDayIndex(rainfall):\n    # Return earliest 0-based index of max value\n    pass\n',
    starterJs: 'function rainiestDayIndex(rainfall) {\n  // Return earliest 0-based index of max value\n}\n',
    tests: [
      { args: [[12, 45, 30, 45]], expected: 1 },
      { args: [[5]], expected: 0 },
      { args: [[-3, -1, -5]], expected: 1 }
    ]
  },
  {
    id: 'prob_014',
    title: 'Filter Out Negative Readings',
    difficulty: 'Easy',
    category: 'Arrays',
    fnName: 'dropNegativeReadings',
    prompt: 'Given an array of integer sensor readings, return a new array containing only the readings that are 0 or greater, preserving their original order.',
    examples: [
      { input: '[4, -2, 0, -9, 11]', output: '[4, 0, 11]' }
    ],
    starterPy: 'def dropNegativeReadings(readings):\n    # Return list without negative numbers\n    pass\n',
    starterJs: 'function dropNegativeReadings(readings) {\n  // Return array without negative numbers\n}\n',
    tests: [
      { args: [[4, -2, 0, -9, 11]], expected: [4, 0, 11] },
      { args: [[-1, -5]], expected: [] },
      { args: [[0, 3, 7]], expected: [0, 3, 7] }
    ]
  },
  {
    id: 'prob_015',
    title: 'Cumulative Tiffin Deliveries',
    difficulty: 'Easy',
    category: 'Arrays',
    fnName: 'runningTiffinTotals',
    prompt: 'Given an array of integers boxes delivered on consecutive days, return an array of the same length where each position holds the cumulative sum up to that day.',
    examples: [
      { input: '[5, 3, 7, 2]', output: '[5, 8, 15, 17]' }
    ],
    starterPy: 'def runningTiffinTotals(boxes):\n    # Return running sum list\n    pass\n',
    starterJs: 'function runningTiffinTotals(boxes) {\n  // Return running sum array\n}\n',
    tests: [
      { args: [[5, 3, 7, 2]], expected: [5, 8, 15, 17] },
      { args: [[]], expected: [] },
      { args: [[10, -4, 6]], expected: [10, 6, 12] }
    ]
  },
  {
    id: 'prob_016',
    title: 'Runner-Up Quiz Score',
    difficulty: 'Easy',
    category: 'Arrays',
    fnName: 'secondHighestScore',
    prompt: 'Given an array of integer scores, return the second largest distinct score. If fewer than two distinct scores exist, return null (None in Python).',
    examples: [
      { input: '[80, 95, 95, 70]', output: '80' },
      { input: '[50, 50]', output: 'null' }
    ],
    starterPy: 'def secondHighestScore(scores):\n    # Return second largest distinct int or None\n    pass\n',
    starterJs: 'function secondHighestScore(scores) {\n  // Return second largest distinct int or null\n}\n',
    tests: [
      { args: [[80, 95, 95, 70]], expected: 80 },
      { args: [[50, 50]], expected: null },
      { args: [[-10, -5, -20]], expected: -10 },
      { args: [[]], expected: null }
    ]
  },
  {
    id: 'prob_017',
    title: 'Rotate Library Shelf Left',
    difficulty: 'Easy',
    category: 'Arrays',
    fnName: 'rotateShelfLeft',
    prompt: 'Given an array books and a non-negative integer steps, return a new array rotated to the left by steps positions.',
    examples: [
      { input: '["A", "B", "C", "D"], 1', output: '["B", "C", "D", "A"]' }
    ],
    starterPy: 'def rotateShelfLeft(books, steps):\n    # Return new list rotated left by steps\n    pass\n',
    starterJs: 'function rotateShelfLeft(books, steps) {\n  // Return new array rotated left by steps\n}\n',
    tests: [
      { args: [['A', 'B', 'C', 'D'], 1], expected: ['B', 'C', 'D', 'A'] },
      { args: [[1, 2, 3], 5], expected: [3, 1, 2] },
      { args: [[], 3], expected: [] },
      { args: [[10, 20], 0], expected: [10, 20] }
    ]
  },
  {
    id: 'prob_018',
    title: 'Merge Two Sorted Queues',
    difficulty: 'Easy',
    category: 'Arrays',
    fnName: 'mergeSortedQueues',
    prompt: 'Given two non-decreasing integer arrays queueA and queueB, combine them into one sorted non-decreasing array and return it.',
    examples: [
      { input: '[1, 4, 7], [2, 4, 9]', output: '[1, 2, 4, 4, 7, 9]' }
    ],
    starterPy: 'def mergeSortedQueues(queueA, queueB):\n    # Return merged sorted list\n    pass\n',
    starterJs: 'function mergeSortedQueues(queueA, queueB) {\n  // Return merged sorted array\n}\n',
    tests: [
      { args: [[1, 4, 7], [2, 4, 9]], expected: [1, 2, 4, 4, 7, 9] },
      { args: [[], [3, 5]], expected: [3, 5] },
      { args: [[-3, 0], [-2, 1]], expected: [-3, -2, 0, 1] }
    ]
  },
  {
    id: 'prob_019',
    title: 'Sum of Step Multiples',
    difficulty: 'Easy',
    category: 'Math',
    fnName: 'sumOfMultiplesUnder',
    prompt: 'Given positive integers limit and step, return the sum of all positive multiples of step that are strictly less than limit.',
    examples: [
      { input: '10, 3', output: '18' },
      { input: '5, 5', output: '0' }
    ],
    starterPy: 'def sumOfMultiplesUnder(limit, step):\n    # Return sum of positive multiples < limit\n    pass\n',
    starterJs: 'function sumOfMultiplesUnder(limit, step) {\n  // Return sum of positive multiples < limit\n}\n',
    tests: [
      { args: [10, 3], expected: 18 },
      { args: [5, 5], expected: 0 },
      { args: [21, 5], expected: 50 }
    ]
  },
  {
    id: 'prob_020',
    title: 'Sum of Digits',
    difficulty: 'Easy',
    category: 'Math',
    fnName: 'sumOfDigits',
    prompt: 'Given a non-negative integer num, compute and return the sum of its base-10 digits.',
    examples: [
      { input: '409', output: '13' },
      { input: '0', output: '0' }
    ],
    starterPy: 'def sumOfDigits(num):\n    # Return sum of digits\n    pass\n',
    starterJs: 'function sumOfDigits(num) {\n  // Return sum of digits\n}\n',
    tests: [
      { args: [409], expected: 13 },
      { args: [0], expected: 0 },
      { args: [9999], expected: 36 }
    ]
  },
  {
    id: 'prob_021',
    title: 'Gregorian Leap Year Check',
    difficulty: 'Easy',
    category: 'Math',
    fnName: 'isLeapCalendarYear',
    prompt: 'Given a positive integer year, return true if it is a leap year (divisible by 400, or divisible by 4 and not by 100), and false otherwise.',
    examples: [
      { input: '2024', output: 'true' },
      { input: '1900', output: 'false' }
    ],
    starterPy: 'def isLeapCalendarYear(year):\n    # Return True or False\n    pass\n',
    starterJs: 'function isLeapCalendarYear(year) {\n  // Return true or false\n}\n',
    tests: [
      { args: [2024], expected: true },
      { args: [1900], expected: false },
      { args: [2000], expected: true },
      { args: [2025], expected: false }
    ]
  },
  {
    id: 'prob_022',
    title: 'Orchard Crate Packing',
    difficulty: 'Easy',
    category: 'Math',
    fnName: 'countBoxesNeeded',
    prompt: 'Given a non-negative integer apples and a positive integer boxCapacity, return the minimum number of boxes needed to pack every apple.',
    examples: [
      { input: '13, 5', output: '3' },
      { input: '0, 5', output: '0' }
    ],
    starterPy: 'def countBoxesNeeded(apples, boxCapacity):\n    # Return minimum boxes required\n    pass\n',
    starterJs: 'function countBoxesNeeded(apples, boxCapacity) {\n  // Return minimum boxes required\n}\n',
    tests: [
      { args: [13, 5], expected: 3 },
      { args: [15, 5], expected: 3 },
      { args: [0, 5], expected: 0 },
      { args: [1, 10], expected: 1 }
    ]
  },
  {
    id: 'prob_023',
    title: 'Greatest Common Step Size',
    difficulty: 'Easy',
    category: 'Math',
    fnName: 'greatestCommonStep',
    prompt: 'Two rhythmic bells chime every a and b beats respectively. Given positive integers a and b, return their greatest common divisor (GCD).',
    examples: [
      { input: '24, 36', output: '12' }
    ],
    starterPy: 'def greatestCommonStep(a, b):\n    # Return GCD of a and b\n    pass\n',
    starterJs: 'function greatestCommonStep(a, b) {\n  // Return GCD of a and b\n}\n',
    tests: [
      { args: [24, 36], expected: 12 },
      { args: [17, 13], expected: 1 },
      { args: [45, 45], expected: 45 }
    ]
  },
  {
    id: 'prob_024',
    title: 'Count Prime Ticket Numbers',
    difficulty: 'Easy',
    category: 'Math',
    fnName: 'countPrimeTickets',
    prompt: 'Given a non-negative integer n, return how many prime numbers exist in the inclusive range 2 to n.',
    examples: [
      { input: '10', output: '4' },
      { input: '1', output: '0' }
    ],
    starterPy: 'def countPrimeTickets(n):\n    # Return count of primes <= n\n    pass\n',
    starterJs: 'function countPrimeTickets(n) {\n  // Return count of primes <= n\n}\n',
    tests: [
      { args: [10], expected: 4 },
      { args: [1], expected: 0 },
      { args: [2], expected: 1 },
      { args: [20], expected: 8 }
    ]
  },
  {
    id: 'prob_025',
    title: 'Count Passing Exam Marks',
    difficulty: 'Easy',
    category: 'Counting',
    fnName: 'countPassingMarks',
    prompt: 'Given an array of integer marks and an integer passMark, return how many students scored at least passMark.',
    examples: [
      { input: '[35, 40, 72, 39], 40', output: '2' }
    ],
    starterPy: 'def countPassingMarks(marks, passMark):\n    # Return count of marks >= passMark\n    pass\n',
    starterJs: 'function countPassingMarks(marks, passMark) {\n  // Return count of marks >= passMark\n}\n',
    tests: [
      { args: [[35, 40, 72, 39], 40], expected: 2 },
      { args: [[10, 20], 50], expected: 0 },
      { args: [[], 33], expected: 0 }
    ]
  },
  {
    id: 'prob_026',
    title: 'Longest Dry Weather Streak',
    difficulty: 'Easy',
    category: 'Counting',
    fnName: 'longestDryStreak',
    prompt: 'Given an array dailyRain of non-negative integers (where 0 means a dry day), return the length of the longest contiguous run of 0s.',
    examples: [
      { input: '[2, 0, 0, 0, 5, 0, 0]', output: '3' }
    ],
    starterPy: 'def longestDryStreak(dailyRain):\n    # Return longest contiguous run of 0s\n    pass\n',
    starterJs: 'function longestDryStreak(dailyRain) {\n  // Return longest contiguous run of 0s\n}\n',
    tests: [
      { args: [[2, 0, 0, 0, 5, 0, 0]], expected: 3 },
      { args: [[1, 2, 3]], expected: 0 },
      { args: [[0, 0, 0, 0]], expected: 4 },
      { args: [[]], expected: 0 }
    ]
  },
  {
    id: 'prob_027',
    title: 'Count Words With Prefix',
    difficulty: 'Easy',
    category: 'Counting',
    fnName: 'countWordsWithPrefix',
    prompt: 'Given an array of strings words and a string prefix, return how many entries in words start with prefix (case-sensitive).',
    examples: [
      { input: '["bus", "butter", "car", "bun"], "bu"', output: '3' }
    ],
    starterPy: 'def countWordsWithPrefix(words, prefix):\n    # Return count starting with prefix\n    pass\n',
    starterJs: 'function countWordsWithPrefix(words, prefix) {\n  // Return count starting with prefix\n}\n',
    tests: [
      { args: [['bus', 'butter', 'car', 'bun'], 'bu'], expected: 3 },
      { args: [['Bus', 'bus'], 'bu'], expected: 1 },
      { args: [['a', 'b'], ''], expected: 2 }
    ]
  },
  {
    id: 'prob_028',
    title: 'Count Trail Elevation Drops',
    difficulty: 'Easy',
    category: 'Counting',
    fnName: 'countStepDrops',
    prompt: 'Given an array of integer elevations along a trail, return how many steps go strictly downhill (an element is strictly smaller than the element directly before it).',
    examples: [
      { input: '[100, 120, 115, 115, 90]', output: '2' }
    ],
    starterPy: 'def countStepDrops(elevations):\n    # Return count of strict decreases\n    pass\n',
    starterJs: 'function countStepDrops(elevations) {\n  // Return count of strict decreases\n}\n',
    tests: [
      { args: [[100, 120, 115, 115, 90]], expected: 2 },
      { args: [[10, 20, 30]], expected: 0 },
      { args: [[5]], expected: 0 }
    ]
  },
  {
    id: 'prob_029',
    title: 'Count Index Parity Matches',
    difficulty: 'Easy',
    category: 'Counting',
    fnName: 'countParityMatches',
    prompt: 'Given an array of integers nums, count how many elements have the same even/odd parity as their 0-based index (both even or both odd).',
    examples: [
      { input: '[4, 7, 3, 9]', output: '3' }
    ],
    starterPy: 'def countParityMatches(nums):\n    # Return count where nums[i] % 2 == i % 2\n    pass\n',
    starterJs: 'function countParityMatches(nums) {\n  // Return count where parity of value matches index\n}\n',
    tests: [
      { args: [[4, 7, 3, 9]], expected: 3 },
      { args: [[1, 2, 3, 4]], expected: 0 },
      { args: [[-2, -1]], expected: 2 }
    ]
  },
  {
    id: 'prob_030',
    title: 'Count Unique Park Visitors',
    difficulty: 'Easy',
    category: 'Counting',
    fnName: 'countUniqueVisitors',
    prompt: 'Given an array of visitor badge strings visits (with possible repeats), return the count of distinct badge strings.',
    examples: [
      { input: '["v1", "v2", "v1", "v3", "v2"]', output: '3' }
    ],
    starterPy: 'def countUniqueVisitors(visits):\n    # Return count of distinct entries\n    pass\n',
    starterJs: 'function countUniqueVisitors(visits) {\n  // Return count of distinct entries\n}\n',
    tests: [
      { args: [['v1', 'v2', 'v1', 'v3', 'v2']], expected: 3 },
      { args: [[]], expected: 0 },
      { args: [['solo', 'solo']], expected: 1 }
    ]
  },
  {
    id: 'prob_031',
    title: 'Tally Canteen Snack Orders',
    difficulty: 'Easy',
    category: 'Maps',
    fnName: 'tallySnackOrders',
    prompt: 'Given an array of snack name strings orders, return a dictionary/object mapping each snack name to the number of times it was ordered.',
    examples: [
      { input: '["samosa", "poha", "samosa"]', output: '{"samosa": 2, "poha": 1}' }
    ],
    starterPy: 'def tallySnackOrders(orders):\n    # Return dict of snack -> count\n    pass\n',
    starterJs: 'function tallySnackOrders(orders) {\n  // Return object of snack -> count\n}\n',
    tests: [
      { args: [['samosa', 'poha', 'samosa']], expected: { samosa: 2, poha: 1 } },
      { args: [[]], expected: {} },
      { args: [['idli', 'idli', 'idli']], expected: { idli: 3 } }
    ]
  },
  {
    id: 'prob_032',
    title: 'Most Frequent Sticker',
    difficulty: 'Easy',
    category: 'Maps',
    fnName: 'mostFrequentSticker',
    prompt: 'Given a non-empty array of sticker name strings stickers, return the name that appears most often. Break ties by returning the alphabetically smallest name.',
    examples: [
      { input: '["star", "moon", "moon", "star"]', output: '"moon"' }
    ],
    starterPy: 'def mostFrequentSticker(stickers):\n    # Return top sticker name (alphabetical on tie)\n    pass\n',
    starterJs: 'function mostFrequentSticker(stickers) {\n  // Return top sticker name (alphabetical on tie)\n}\n',
    tests: [
      { args: [['star', 'moon', 'moon', 'star']], expected: 'moon' },
      { args: [['sun', 'cloud', 'sun']], expected: 'sun' },
      { args: [['leaf']], expected: 'leaf' }
    ]
  },
  {
    id: 'prob_033',
    title: 'Invert Classroom Roster',
    difficulty: 'Easy',
    category: 'Maps',
    fnName: 'invertRosterMap',
    prompt: 'Given a dictionary/object rollToName mapping string roll numbers to unique student names, return a new dictionary/object mapping each student name to their roll number.',
    examples: [
      { input: '{"101": "Ananya", "102": "Kabir"}', output: '{"Ananya": "101", "Kabir": "102"}' }
    ],
    starterPy: 'def invertRosterMap(rollToName):\n    # Return inverted dict name -> roll\n    pass\n',
    starterJs: 'function invertRosterMap(rollToName) {\n  // Return inverted object name -> roll\n}\n',
    tests: [
      { args: [{ '101': 'Ananya', '102': 'Kabir' }], expected: { Ananya: '101', Kabir: '102' } },
      { args: [{}], expected: {} },
      { args: [{ A1: 'Zoya' }], expected: { Zoya: 'A1' } }
    ]
  },
  {
    id: 'prob_034',
    title: 'Grocery Cart Total Cost',
    difficulty: 'Easy',
    category: 'Maps',
    fnName: 'totalCartAmount',
    prompt: 'Given a dictionary/object priceBook mapping item names to integer unit prices, and an array cart of item names (ignoring any item missing from priceBook), return the total integer cost.',
    examples: [
      { input: '{"milk": 30, "bread": 25}, ["milk", "bread", "milk"]', output: '85' }
    ],
    starterPy: 'def totalCartAmount(priceBook, cart):\n    # Return total integer price\n    pass\n',
    starterJs: 'function totalCartAmount(priceBook, cart) {\n  // Return total integer price\n}\n',
    tests: [
      { args: [{ milk: 30, bread: 25 }, ['milk', 'bread', 'milk']], expected: 85 },
      { args: [{ tea: 50 }, ['coffee']], expected: 0 },
      { args: [{ apple: 12 }, []], expected: 0 }
    ]
  },
  {
    id: 'prob_035',
    title: 'Group Words by Initial Letter',
    difficulty: 'Easy',
    category: 'Maps',
    fnName: 'groupWordsByFirstLetter',
    prompt: 'Given an array of non-empty lowercase strings words, return a dictionary/object mapping each initial character to an array of words starting with that character in their original order.',
    examples: [
      { input: '["ant", "bat", "apple"]', output: '{"a": ["ant", "apple"], "b": ["bat"]}' }
    ],
    starterPy: 'def groupWordsByFirstLetter(words):\n    # Return dict of first_char -> list of words\n    pass\n',
    starterJs: 'function groupWordsByFirstLetter(words) {\n  // Return object of firstChar -> array of words\n}\n',
    tests: [
      { args: [['ant', 'bat', 'apple']], expected: { a: ['ant', 'apple'], b: ['bat'] } },
      { args: [[]], expected: {} },
      { args: [['kite', 'key']], expected: { k: ['kite', 'key'] } }
    ]
  },
  {
    id: 'prob_036',
    title: 'Merge Two Pantry Inventories',
    difficulty: 'Easy',
    category: 'Maps',
    fnName: 'mergeInventoryCounts',
    prompt: 'Given two dictionaries/objects stockA and stockB mapping item names to integer quantities, return a combined dictionary/object with the summed quantity for every item present in either input.',
    examples: [
      { input: '{"rice": 3, "dal": 2}, {"dal": 4, "oil": 1}', output: '{"rice": 3, "dal": 6, "oil": 1}' }
    ],
    starterPy: 'def mergeInventoryCounts(stockA, stockB):\n    # Return merged dict with summed counts\n    pass\n',
    starterJs: 'function mergeInventoryCounts(stockA, stockB) {\n  // Return merged object with summed counts\n}\n',
    tests: [
      { args: [{ rice: 3, dal: 2 }, { dal: 4, oil: 1 }], expected: { rice: 3, dal: 6, oil: 1 } },
      { args: [{}, { salt: 5 }], expected: { salt: 5 } },
      { args: [{}, {}], expected: {} }
    ]
  },
  {
    id: 'prob_037',
    title: 'Sorted Parcel Pair For Weight',
    difficulty: 'Medium',
    category: 'Two Pointers',
    fnName: 'findTargetParcelPair',
    prompt: 'Given a sorted non-decreasing integer array weights and an integer target, return [i, j] (0-based indices with i < j) of two items summing to target, or [] if none exist. Assume at most one valid pair exists.',
    examples: [
      { input: '[2, 5, 8, 12, 15], 13', output: '[1, 2]' },
      { input: '[1, 4, 9], 7', output: '[]' }
    ],
    starterPy: 'def findTargetParcelPair(weights, target):\n    # Return [i, j] or []\n    pass\n',
    starterJs: 'function findTargetParcelPair(weights, target) {\n  // Return [i, j] or []\n}\n',
    tests: [
      { args: [[2, 5, 8, 12, 15], 13], expected: [1, 2] },
      { args: [[1, 4, 9], 7], expected: [] },
      { args: [[-4, -1, 3, 6], 2], expected: [0, 3] }
    ]
  },
  {
    id: 'prob_038',
    title: 'Keep At Most Two Copies',
    difficulty: 'Medium',
    category: 'Two Pointers',
    fnName: 'capSortedDuplicates',
    prompt: 'Given a sorted non-decreasing integer array nums, return a new sorted array where each distinct integer appears at most twice.',
    examples: [
      { input: '[1, 1, 1, 2, 2, 3]', output: '[1, 1, 2, 2, 3]' }
    ],
    starterPy: 'def capSortedDuplicates(nums):\n    # Return new list keeping at most 2 copies of each value\n    pass\n',
    starterJs: 'function capSortedDuplicates(nums) {\n  // Return new array keeping at most 2 copies of each value\n}\n',
    tests: [
      { args: [[1, 1, 1, 2, 2, 3]], expected: [1, 1, 2, 2, 3] },
      { args: [[5, 5, 5, 5]], expected: [5, 5] },
      { args: [[]], expected: [] }
    ]
  },
  {
    id: 'prob_039',
    title: 'Sorted Squares of Offsets',
    difficulty: 'Medium',
    category: 'Two Pointers',
    fnName: 'squaresSortedReadings',
    prompt: 'Given a sorted non-decreasing integer array readings (which may include negative values), return a new array of the squares of each element sorted in non-decreasing order.',
    examples: [
      { input: '[-5, -2, 0, 3, 4]', output: '[0, 4, 9, 16, 25]' }
    ],
    starterPy: 'def squaresSortedReadings(readings):\n    # Return sorted list of squared values\n    pass\n',
    starterJs: 'function squaresSortedReadings(readings) {\n  // Return sorted array of squared values\n}\n',
    tests: [
      { args: [[-5, -2, 0, 3, 4]], expected: [0, 4, 9, 16, 25] },
      { args: [[-3, -1]], expected: [1, 9] },
      { args: [[0, 2, 5]], expected: [0, 4, 25] }
    ]
  },
  {
    id: 'prob_040',
    title: 'Verify Event Log Subsequence',
    difficulty: 'Medium',
    category: 'Two Pointers',
    fnName: 'isSubsequencePattern',
    prompt: 'Given two strings shortCode and fullLog, return true if every character of shortCode appears inside fullLog in the same left-to-right order (not necessarily adjacent), else false.',
    examples: [
      { input: '"abc", "a1b2c3"', output: 'true' },
      { input: '"acb", "abc"', output: 'false' }
    ],
    starterPy: 'def isSubsequencePattern(shortCode, fullLog):\n    # Return True or False\n    pass\n',
    starterJs: 'function isSubsequencePattern(shortCode, fullLog) {\n  // Return true or false\n}\n',
    tests: [
      { args: ['abc', 'a1b2c3'], expected: true },
      { args: ['acb', 'abc'], expected: false },
      { args: ['', 'anything'], expected: true },
      { args: ['xyz', 'xy'], expected: false }
    ]
  },
  {
    id: 'prob_041',
    title: 'Peak Footfall Window',
    difficulty: 'Medium',
    category: 'Sliding Window',
    fnName: 'maxWindowTraffic',
    prompt: 'Given an integer array visitors and a positive integer k (k <= length of visitors), return the maximum sum of any k consecutive elements.',
    examples: [
      { input: '[12, 4, 9, 15, 3, 8], 3', output: '28' }
    ],
    starterPy: 'def maxWindowTraffic(visitors, k):\n    # Return max sum of k consecutive items\n    pass\n',
    starterJs: 'function maxWindowTraffic(visitors, k) {\n  // Return max sum of k consecutive items\n}\n',
    tests: [
      { args: [[12, 4, 9, 15, 3, 8], 3], expected: 28 },
      { args: [[5, -2, 7], 2], expected: 5 },
      { args: [[-4, -1, -3], 2], expected: -4 }
    ]
  },
  {
    id: 'prob_042',
    title: 'Longest Distinct Character Span',
    difficulty: 'Medium',
    category: 'Sliding Window',
    fnName: 'longestUniqueCharSpan',
    prompt: 'Given a string stream, return the length of the longest contiguous substring that contains no repeated characters.',
    examples: [
      { input: '"abcbda"', output: '4' },
      { input: '"zzzz"', output: '1' }
    ],
    starterPy: 'def longestUniqueCharSpan(stream):\n    # Return max length of substring with unique chars\n    pass\n',
    starterJs: 'function longestUniqueCharSpan(stream) {\n  // Return max length of substring with unique chars\n}\n',
    tests: [
      { args: ['abcbda'], expected: 4 },
      { args: ['zzzz'], expected: 1 },
      { args: [''], expected: 0 },
      { args: ['pwwkew'], expected: 3 }
    ]
  },
  {
    id: 'prob_043',
    title: 'Shortest Window Reaching Quota',
    difficulty: 'Medium',
    category: 'Sliding Window',
    fnName: 'shortestWindowAtLeast',
    prompt: 'Given an array of positive integers packets and a positive integer target, return the minimum length of a contiguous subarray whose sum is at least target, or 0 if no such subarray exists.',
    examples: [
      { input: '[2, 3, 1, 2, 4, 3], 7', output: '2' }
    ],
    starterPy: 'def shortestWindowAtLeast(packets, target):\n    # Return shortest length with sum >= target, or 0\n    pass\n',
    starterJs: 'function shortestWindowAtLeast(packets, target) {\n  // Return shortest length with sum >= target, or 0\n}\n',
    tests: [
      { args: [[2, 3, 1, 2, 4, 3], 7], expected: 2 },
      { args: [[1, 2, 3], 10], expected: 0 },
      { args: [[5, 1, 1], 5], expected: 1 }
    ]
  },
  {
    id: 'prob_044',
    title: 'Windows Above Average Threshold',
    difficulty: 'Medium',
    category: 'Sliding Window',
    fnName: 'countAveragesAbove',
    prompt: 'Given an integer array temps, a positive integer k, and an integer threshold, return how many contiguous subarrays of length k have an average greater than or equal to threshold.',
    examples: [
      { input: '[2, 2, 2, 5, 5, 5], 3, 4', output: '2' }
    ],
    starterPy: 'def countAveragesAbove(temps, k, threshold):\n    # Return count of k-windows with average >= threshold\n    pass\n',
    starterJs: 'function countAveragesAbove(temps, k, threshold) {\n  // Return count of k-windows with average >= threshold\n}\n',
    tests: [
      { args: [[2, 2, 2, 5, 5, 5], 3, 4], expected: 2 },
      { args: [[10, 12, 8], 2, 11], expected: 1 },
      { args: [[1, 2], 3, 1], expected: 0 }
    ]
  },
  {
    id: 'prob_045',
    title: 'Group Scrambled Words',
    difficulty: 'Medium',
    category: 'Hashing',
    fnName: 'groupAnagramsSorted',
    prompt: 'Given an array of lowercase words, group anagrams together. Sort each group alphabetically, and sort the outer list by the first word of each group alphabetically.',
    examples: [
      { input: '["tea", "eat", "bat", "ate"]', output: '[["ate", "eat", "tea"], ["bat"]]' }
    ],
    starterPy: 'def groupAnagramsSorted(words):\n    # Return sorted groups of anagrams\n    pass\n',
    starterJs: 'function groupAnagramsSorted(words) {\n  // Return sorted groups of anagrams\n}\n',
    tests: [
      { args: [['tea', 'eat', 'bat', 'ate']], expected: [['ate', 'eat', 'tea'], ['bat']] },
      { args: [[]], expected: [] },
      { args: [['listen', 'silent', 'enlist']], expected: [['enlist', 'listen', 'silent']] }
    ]
  },
  {
    id: 'prob_046',
    title: 'Longest Consecutive Badge Run',
    difficulty: 'Medium',
    category: 'Hashing',
    fnName: 'longestConsecutiveIds',
    prompt: 'Given an unsorted array of integers badgeIds, return the length of the longest run of consecutive integer values (e.g., 4, 5, 6 has length 3).',
    examples: [
      { input: '[10, 4, 11, 5, 6, 4]', output: '3' }
    ],
    starterPy: 'def longestConsecutiveIds(badgeIds):\n    # Return length of longest consecutive integer sequence\n    pass\n',
    starterJs: 'function longestConsecutiveIds(badgeIds) {\n  // Return length of longest consecutive integer sequence\n}\n',
    tests: [
      { args: [[10, 4, 11, 5, 6, 4]], expected: 3 },
      { args: [[]], expected: 0 },
      { args: [[-1, 0, 1, 2, 9]], expected: 4 }
    ]
  },
  {
    id: 'prob_047',
    title: 'Count Subarrays Matching Sum',
    difficulty: 'Medium',
    category: 'Hashing',
    fnName: 'countSubarraysWithSum',
    prompt: 'Given an integer array deltas (which may contain negative values and zeros) and an integer target, return the total number of contiguous subarrays whose sum equals target.',
    examples: [
      { input: '[1, 2, -1, 2], 2', output: '3' }
    ],
    starterPy: 'def countSubarraysWithSum(deltas, target):\n    # Return count of contiguous subarrays summing to target\n    pass\n',
    starterJs: 'function countSubarraysWithSum(deltas, target) {\n  // Return count of contiguous subarrays summing to target\n}\n',
    tests: [
      { args: [[1, 2, -1, 2], 2], expected: 3 },
      { args: [[0, 0, 0], 0], expected: 6 },
      { args: [[3, 4, 7, 2, -3, 1, 4, 2], 7], expected: 4 }
    ]
  },
  {
    id: 'prob_048',
    title: 'Balanced Bracket Expression',
    difficulty: 'Medium',
    category: 'Stacks',
    fnName: 'areBracketsBalanced',
    prompt: 'Given a string expr that may contain brackets (), [], {} alongside other characters, return true if all brackets are properly nested and closed, and false otherwise.',
    examples: [
      { input: '"[(a+b)*{c}]"', output: 'true' },
      { input: '"([)]"', output: 'false' }
    ],
    starterPy: 'def areBracketsBalanced(expr):\n    # Return True or False\n    pass\n',
    starterJs: 'function areBracketsBalanced(expr) {\n  // Return true or false\n}\n',
    tests: [
      { args: ['[(a+b)*{c}]'], expected: true },
      { args: ['([)]'], expected: false },
      { args: ['((('], expected: false },
      { args: ['hello'], expected: true }
    ]
  },
  {
    id: 'prob_049',
    title: 'Evaluate Postfix Calculator',
    difficulty: 'Medium',
    category: 'Stacks',
    fnName: 'evaluateReversePolish',
    prompt: 'Given a valid non-empty array of string tokens representing integers and binary operators "+", "-", or "*", evaluate the postfix (Reverse Polish) expression and return the integer result.',
    examples: [
      { input: '["3", "4", "+", "2", "*"]', output: '14' }
    ],
    starterPy: 'def evaluateReversePolish(tokens):\n    # Return integer result of postfix expression\n    pass\n',
    starterJs: 'function evaluateReversePolish(tokens) {\n  // Return integer result of postfix expression\n}\n',
    tests: [
      { args: [['3', '4', '+', '2', '*']], expected: 14 },
      { args: [['5', '1', '2', '+', '4', '*', '+', '3', '-']], expected: 14 },
      { args: [['-6', '2', '-']], expected: -8 }
    ]
  },
  {
    id: 'prob_050',
    title: 'Wait Days For Warmer Weather',
    difficulty: 'Medium',
    category: 'Stacks',
    fnName: 'daysUntilWarmer',
    prompt: 'Given an integer array temps of daily temperatures, return an array where index i holds the number of days to wait after day i for a strictly warmer day, or 0 if none follows.',
    examples: [
      { input: '[24, 25, 23, 21, 27]', output: '[1, 3, 2, 1, 0]' }
    ],
    starterPy: 'def daysUntilWarmer(temps):\n    # Return list of wait days\n    pass\n',
    starterJs: 'function daysUntilWarmer(temps) {\n  // Return array of wait days\n}\n',
    tests: [
      { args: [[24, 25, 23, 21, 27]], expected: [1, 3, 2, 1, 0] },
      { args: [[30, 28, 25]], expected: [0, 0, 0] },
      { args: [[20, 20, 21]], expected: [2, 1, 0] }
    ]
  },
  {
    id: 'prob_051',
    title: 'Merge Overlapping Busy Slots',
    difficulty: 'Medium',
    category: 'Intervals',
    fnName: 'mergeBusySlots',
    prompt: 'Given an array of [start, end] integer intervals (start <= end), merge all overlapping or touching intervals (where nextStart <= currentEnd) and return the result sorted by start.',
    examples: [
      { input: '[[5, 8], [1, 3], [2, 5], [10, 12]]', output: '[[1, 8], [10, 12]]' }
    ],
    starterPy: 'def mergeBusySlots(slots):\n    # Return merged sorted intervals\n    pass\n',
    starterJs: 'function mergeBusySlots(slots) {\n  // Return merged sorted intervals\n}\n',
    tests: [
      { args: [[[5, 8], [1, 3], [2, 5], [10, 12]]], expected: [[1, 8], [10, 12]] },
      { args: [[]], expected: [] },
      { args: [[[1, 10], [2, 4], [6, 8]]], expected: [[1, 10]] }
    ]
  },
  {
    id: 'prob_052',
    title: 'Minimum Study Rooms Needed',
    difficulty: 'Medium',
    category: 'Intervals',
    fnName: 'maxMeetingRoomsUsed',
    prompt: 'Given an array of [start, end] integer intervals (start < end), return the minimum number of rooms needed so no two overlapping bookings share a room. A booking ending at t does not overlap one starting at t.',
    examples: [
      { input: '[[0, 30], [5, 10], [15, 20]]', output: '2' }
    ],
    starterPy: 'def maxMeetingRoomsUsed(bookings):\n    # Return minimum simultaneous rooms required\n    pass\n',
    starterJs: 'function maxMeetingRoomsUsed(bookings) {\n  // Return minimum simultaneous rooms required\n}\n',
    tests: [
      { args: [[[0, 30], [5, 10], [15, 20]]], expected: 2 },
      { args: [[[1, 5], [5, 9], [9, 12]]], expected: 1 },
      { args: [[]], expected: 0 },
      { args: [[[1, 4], [2, 5], [3, 6]]], expected: 3 }
    ]
  },
  {
    id: 'prob_053',
    title: 'Clockwise Spiral Parcel Scan',
    difficulty: 'Medium',
    category: 'Matrix',
    fnName: 'spiralWalkMatrix',
    prompt: 'Given a non-empty 2D rectangular integer grid, return a 1D array of all elements visited in clockwise spiral order starting from the top-left corner.',
    examples: [
      { input: '[[1, 2, 3], [4, 5, 6], [7, 8, 9]]', output: '[1, 2, 3, 6, 9, 8, 7, 4, 5]' }
    ],
    starterPy: 'def spiralWalkMatrix(grid):\n    # Return 1D list in clockwise spiral order\n    pass\n',
    starterJs: 'function spiralWalkMatrix(grid) {\n  // Return 1D array in clockwise spiral order\n}\n',
    tests: [
      { args: [[[1, 2, 3], [4, 5, 6], [7, 8, 9]]], expected: [1, 2, 3, 6, 9, 8, 7, 4, 5] },
      { args: [[[1, 2, 3, 4], [5, 6, 7, 8]]], expected: [1, 2, 3, 4, 8, 7, 6, 5] },
      { args: [[[7], [8], [9]]], expected: [7, 8, 9] }
    ]
  },
  {
    id: 'prob_054',
    title: 'Rotate Photo Grid 90 Degrees',
    difficulty: 'Medium',
    category: 'Matrix',
    fnName: 'rotateGridClockwise',
    prompt: 'Given a square N x N 2D array grid, return a new N x N 2D array obtained by rotating grid 90 degrees clockwise.',
    examples: [
      { input: '[[1, 2], [3, 4]]', output: '[[3, 1], [4, 2]]' }
    ],
    starterPy: 'def rotateGridClockwise(grid):\n    # Return new grid rotated 90 degrees clockwise\n    pass\n',
    starterJs: 'function rotateGridClockwise(grid) {\n  // Return new grid rotated 90 degrees clockwise\n}\n',
    tests: [
      { args: [[[1, 2], [3, 4]]], expected: [[3, 1], [4, 2]] },
      { args: [[[1, 2, 3], [4, 5, 6], [7, 8, 9]]], expected: [[7, 4, 1], [8, 5, 2], [9, 6, 3]] },
      { args: [[[42]]], expected: [[42]] }
    ]
  }
];
