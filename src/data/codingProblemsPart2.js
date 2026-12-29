// Original Medium (prob_055 - prob_076) and Hard (prob_077 - prob_106) coding problems
export const CODING_PROBLEMS_PART2 = [
  {
    "id": "prob_055",
    "title": "Tiffin Box Nesting Depth",
    "difficulty": "Medium",
    "category": "Recursion",
    "fnName": "maxTiffinDepth",
    "prompt": "Given a nested array `tiffin` where integers represent spice jars and inner arrays represent nested containers, recursively return the maximum container nesting depth. A single flat or empty array `[]` has depth 1.",
    "examples": [
      {
        "input": "[[1,[2,[3]],4]]",
        "output": "3"
      }
    ],
    "starterPy": "def maxTiffinDepth(tiffin):\n    # Return result\n    pass\n",
    "starterJs": "function maxTiffinDepth(tiffin) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            1,
            [
              2,
              [
                3
              ]
            ],
            4
          ]
        ],
        "expected": 3
      },
      {
        "args": [
          []
        ],
        "expected": 1
      },
      {
        "args": [
          [
            [],
            [
              [],
              [
                []
              ]
            ]
          ]
        ],
        "expected": 4
      },
      {
        "args": [
          [
            10,
            20,
            30
          ]
        ],
        "expected": 1
      }
    ]
  },
  {
    "id": "prob_056",
    "title": "Postage Stamp Combinations",
    "difficulty": "Medium",
    "category": "Recursion",
    "fnName": "countStampCombos",
    "prompt": "Given an array of distinct positive stamp denominations `stamps` and a non-negative integer `amount`, recursively count the number of unique combinations of stamps (with unlimited supply of each) that sum to `amount`. Order does not matter.",
    "examples": [
      {
        "input": "[[2,5,10],10]",
        "output": "3"
      }
    ],
    "starterPy": "def countStampCombos(stamps, amount):\n    # Return result\n    pass\n",
    "starterJs": "function countStampCombos(stamps, amount) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            2,
            5,
            10
          ],
          10
        ],
        "expected": 3
      },
      {
        "args": [
          [
            1,
            2,
            5
          ],
          5
        ],
        "expected": 4
      },
      {
        "args": [
          [
            3,
            7
          ],
          5
        ],
        "expected": 0
      },
      {
        "args": [
          [
            2,
            4
          ],
          0
        ],
        "expected": 1
      }
    ]
  },
  {
    "id": "prob_057",
    "title": "Archive Byte Calculator",
    "difficulty": "Medium",
    "category": "Recursion",
    "fnName": "totalArchiveBytes",
    "prompt": "Given a nested plain object `folder` where keys map either to non-negative integer file sizes or nested subfolder objects, recursively return the sum of all visible file sizes. Any file or subfolder whose key begins with `.` (and everything inside it) must be skipped.",
    "examples": [
      {
        "input": "[{\"main.py\":120,\".cache\":{\"a.bin\":500},\"sub\":{\"data.csv\":80,\".env\":20}}]",
        "output": "200"
      }
    ],
    "starterPy": "def totalArchiveBytes(folder):\n    # Return result\n    pass\n",
    "starterJs": "function totalArchiveBytes(folder) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          {
            "main.py": 120,
            ".cache": {
              "a.bin": 500
            },
            "sub": {
              "data.csv": 80,
              ".env": 20
            }
          }
        ],
        "expected": 200
      },
      {
        "args": [
          {}
        ],
        "expected": 0
      },
      {
        "args": [
          {
            ".git": {
              "obj": 999
            },
            "docs": {
              "a.txt": 10,
              "b": {
                "c.txt": 15
              }
            }
          }
        ],
        "expected": 25
      },
      {
        "args": [
          {
            "readme": 42,
            "assets": {
              "logo": 100,
              "icons": {
                "app": 58
              }
            }
          }
        ],
        "expected": 200
      }
    ]
  },
  {
    "id": "prob_058",
    "title": "Voucher Token Reduction",
    "difficulty": "Medium",
    "category": "Recursion",
    "fnName": "minTokenSplits",
    "prompt": "A digital voucher of integer value `n` (`n >= 1`) can be reduced in one step to `n - 1`, or to `floor(n / 2)` (when `n >= 2`), or to `floor(n / 3)` (when `n >= 3`). Recursively compute the minimum number of steps needed to reduce `n` down to `1`.",
    "examples": [
      {
        "input": "[10]",
        "output": "2"
      }
    ],
    "starterPy": "def minTokenSplits(n):\n    # Return result\n    pass\n",
    "starterJs": "function minTokenSplits(n) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          10
        ],
        "expected": 2
      },
      {
        "args": [
          1
        ],
        "expected": 0
      },
      {
        "args": [
          6
        ],
        "expected": 2
      },
      {
        "args": [
          25
        ],
        "expected": 3
      }
    ]
  },
  {
    "id": "prob_059",
    "title": "Tempo Parcel Capacity",
    "difficulty": "Medium",
    "category": "Binary Search",
    "fnName": "minTempoCapacity",
    "prompt": "Given an array `weights` of parcel weights in dispatch order and an integer `maxTrips`, each trip carries a contiguous slice of parcels without exceeding capacity `C`. Return the minimum integer capacity `C` needed to dispatch all parcels within `maxTrips` trips.",
    "examples": [
      {
        "input": "[[10,20,30],2]",
        "output": "30"
      }
    ],
    "starterPy": "def minTempoCapacity(weights, maxTrips):\n    # Return result\n    pass\n",
    "starterJs": "function minTempoCapacity(weights, maxTrips) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            10,
            20,
            30
          ],
          2
        ],
        "expected": 30
      },
      {
        "args": [
          [
            5,
            5,
            5,
            5
          ],
          4
        ],
        "expected": 5
      },
      {
        "args": [
          [
            7,
            2,
            5,
            10,
            8
          ],
          2
        ],
        "expected": 18
      },
      {
        "args": [
          [
            12,
            8,
            15,
            6,
            9
          ],
          3
        ],
        "expected": 20
      }
    ]
  },
  {
    "id": "prob_060",
    "title": "Ticket Counter Processing Rate",
    "difficulty": "Medium",
    "category": "Binary Search",
    "fnName": "minCounterRate",
    "prompt": "Given an integer array `batches` of ticket counts across counters and an integer `maxHours` (`maxHours >= batches.length`), a clerk processes at constant integer rate `r` tickets/hour, spending `ceil(b / r)` whole hours on each batch. Return the minimum integer rate `r` to clear all batches within `maxHours`.",
    "examples": [
      {
        "input": "[[30,11,23,4,20],5]",
        "output": "30"
      }
    ],
    "starterPy": "def minCounterRate(batches, maxHours):\n    # Return result\n    pass\n",
    "starterJs": "function minCounterRate(batches, maxHours) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            30,
            11,
            23,
            4,
            20
          ],
          5
        ],
        "expected": 30
      },
      {
        "args": [
          [
            30,
            11,
            23,
            4,
            20
          ],
          6
        ],
        "expected": 23
      },
      {
        "args": [
          [
            10,
            10,
            10
          ],
          6
        ],
        "expected": 5
      },
      {
        "args": [
          [
            100
          ],
          4
        ],
        "expected": 25
      }
    ]
  },
  {
    "id": "prob_061",
    "title": "Rotated Timetable Lookup",
    "difficulty": "Medium",
    "category": "Binary Search",
    "fnName": "findRotatedSlot",
    "prompt": "Given a strictly increasing array of train departure minutes `slots` circularly rotated at an unknown pivot, and an integer `target`, return the 0-based index of `target` in `slots`, or `-1` if not found.",
    "examples": [
      {
        "input": "[[450,480,510,30,60,90],60]",
        "output": "4"
      }
    ],
    "starterPy": "def findRotatedSlot(slots, target):\n    # Return result\n    pass\n",
    "starterJs": "function findRotatedSlot(slots, target) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            450,
            480,
            510,
            30,
            60,
            90
          ],
          60
        ],
        "expected": 4
      },
      {
        "args": [
          [
            450,
            480,
            510,
            30,
            60,
            90
          ],
          100
        ],
        "expected": -1
      },
      {
        "args": [
          [
            10,
            20,
            30
          ],
          10
        ],
        "expected": 0
      },
      {
        "args": [
          [
            5
          ],
          5
        ],
        "expected": 0
      }
    ]
  },
  {
    "id": "prob_062",
    "title": "Solar Pole Spacing",
    "difficulty": "Medium",
    "category": "Binary Search",
    "fnName": "maxPoleDistance",
    "prompt": "Given an array `spots` of candidate kilometer positions along a highway and an integer `poles` (`2 <= poles <= spots.length`), select `poles` spots to install solar lamps. Return the largest possible minimum distance between any two installed poles.",
    "examples": [
      {
        "input": "[[1,2,8,4,9],3]",
        "output": "3"
      }
    ],
    "starterPy": "def maxPoleDistance(spots, poles):\n    # Return result\n    pass\n",
    "starterJs": "function maxPoleDistance(spots, poles) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            1,
            2,
            8,
            4,
            9
          ],
          3
        ],
        "expected": 3
      },
      {
        "args": [
          [
            10,
            20,
            30,
            40
          ],
          2
        ],
        "expected": 30
      },
      {
        "args": [
          [
            5,
            17,
            100,
            11
          ],
          3
        ],
        "expected": 12
      },
      {
        "args": [
          [
            0,
            3,
            6,
            9,
            12
          ],
          5
        ],
        "expected": 3
      }
    ]
  },
  {
    "id": "prob_063",
    "title": "Auto-Rickshaw Priority Sort",
    "difficulty": "Medium",
    "category": "Sorting",
    "fnName": "sortTripsByPriority",
    "prompt": "Given an array of trip objects `{ id, zone, fare }` (`id` string, `zone` integer, `fare` number), sort them by `fare` descending, then `zone` ascending on ties, then `id` lexicographically ascending. Return an array of the sorted `id` strings.",
    "examples": [
      {
        "input": "[[{\"id\":\"R2\",\"zone\":3,\"fare\":150},{\"id\":\"R1\",\"zone\":1,\"fare\":150},{\"id\":\"R3\",\"zone\":2,\"fare\":220}]]",
        "output": "[\"R3\",\"R1\",\"R2\"]"
      }
    ],
    "starterPy": "def sortTripsByPriority(trips):\n    # Return result\n    pass\n",
    "starterJs": "function sortTripsByPriority(trips) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            {
              "id": "R2",
              "zone": 3,
              "fare": 150
            },
            {
              "id": "R1",
              "zone": 1,
              "fare": 150
            },
            {
              "id": "R3",
              "zone": 2,
              "fare": 220
            }
          ]
        ],
        "expected": [
          "R3",
          "R1",
          "R2"
        ]
      },
      {
        "args": [
          [
            {
              "id": "B",
              "zone": 1,
              "fare": 50
            },
            {
              "id": "A",
              "zone": 1,
              "fare": 50
            }
          ]
        ],
        "expected": [
          "A",
          "B"
        ]
      },
      {
        "args": [
          []
        ],
        "expected": []
      },
      {
        "args": [
          [
            {
              "id": "Z",
              "zone": 5,
              "fare": 90
            },
            {
              "id": "M",
              "zone": 2,
              "fare": 120
            },
            {
              "id": "K",
              "zone": 4,
              "fare": 120
            }
          ]
        ],
        "expected": [
          "M",
          "K",
          "Z"
        ]
      }
    ]
  },
  {
    "id": "prob_064",
    "title": "Warehouse Pallet Pairing",
    "difficulty": "Medium",
    "category": "Sorting",
    "fnName": "minWarehousePallets",
    "prompt": "Given an array `widths` of crate widths and `maxCombined` representing the maximum combined width of at most two crates placed on one pallet, return the minimum number of pallets required to hold all crates. Every crate satisfies `width <= maxCombined`.",
    "examples": [
      {
        "input": "[[3,2,2,1],3]",
        "output": "3"
      }
    ],
    "starterPy": "def minWarehousePallets(widths, maxCombined):\n    # Return result\n    pass\n",
    "starterJs": "function minWarehousePallets(widths, maxCombined) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            3,
            2,
            2,
            1
          ],
          3
        ],
        "expected": 3
      },
      {
        "args": [
          [
            3,
            5,
            3,
            4
          ],
          5
        ],
        "expected": 4
      },
      {
        "args": [
          [
            1,
            2,
            3,
            4
          ],
          5
        ],
        "expected": 2
      },
      {
        "args": [
          [
            5
          ],
          5
        ],
        "expected": 1
      }
    ]
  },
  {
    "id": "prob_065",
    "title": "Largest Fleet Badge Code",
    "difficulty": "Medium",
    "category": "Sorting",
    "fnName": "largestBadgeCode",
    "prompt": "Given an array of non-negative integers `nums`, reorder them so their string concatenation yields the largest possible numeric string. Return that badge code string without unnecessary leading zeros.",
    "examples": [
      {
        "input": "[[3,30,34,5,9]]",
        "output": "\"9534330\""
      }
    ],
    "starterPy": "def largestBadgeCode(nums):\n    # Return result\n    pass\n",
    "starterJs": "function largestBadgeCode(nums) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            3,
            30,
            34,
            5,
            9
          ]
        ],
        "expected": "9534330"
      },
      {
        "args": [
          [
            10,
            2
          ]
        ],
        "expected": "210"
      },
      {
        "args": [
          [
            0,
            0,
            0
          ]
        ],
        "expected": "0"
      },
      {
        "args": [
          [
            12,
            121
          ]
        ],
        "expected": "12121"
      }
    ]
  },
  {
    "id": "prob_066",
    "title": "Ring Road Diesel Loop",
    "difficulty": "Medium",
    "category": "Greedy",
    "fnName": "canCompleteLoop",
    "prompt": "Along a circular ring road of `n` depots, `fuel[i]` is the fuel added at depot `i` and `cost[i]` is the fuel consumed traveling clockwise to `(i + 1) % n`. Return the starting depot index that allows an initially empty truck to complete the circuit, or `-1` if impossible (guaranteed unique if valid).",
    "examples": [
      {
        "input": "[[1,2,3,4,5],[3,4,5,1,2]]",
        "output": "3"
      }
    ],
    "starterPy": "def canCompleteLoop(fuel, cost):\n    # Return result\n    pass\n",
    "starterJs": "function canCompleteLoop(fuel, cost) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            1,
            2,
            3,
            4,
            5
          ],
          [
            3,
            4,
            5,
            1,
            2
          ]
        ],
        "expected": 3
      },
      {
        "args": [
          [
            2,
            3,
            4
          ],
          [
            3,
            4,
            3
          ]
        ],
        "expected": -1
      },
      {
        "args": [
          [
            5,
            1,
            2,
            3,
            4
          ],
          [
            4,
            4,
            1,
            5,
            1
          ]
        ],
        "expected": 4
      },
      {
        "args": [
          [
            4
          ],
          [
            4
          ]
        ],
        "expected": 0
      }
    ]
  },
  {
    "id": "prob_067",
    "title": "Junction Platform Allocation",
    "difficulty": "Medium",
    "category": "Greedy",
    "fnName": "minStationPlatforms",
    "prompt": "Given equal-length integer arrays `arrivals` and `departures` of train times at a railway junction, return the minimum number of platforms required so no train waits. If a train arrives at or before another train departs (`arrival <= departure`), separate platforms are needed.",
    "examples": [
      {
        "input": "[[900,940,950,1100,1500,1800],[910,1200,1120,1130,1900,2000]]",
        "output": "3"
      }
    ],
    "starterPy": "def minStationPlatforms(arrivals, departures):\n    # Return result\n    pass\n",
    "starterJs": "function minStationPlatforms(arrivals, departures) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            900,
            940,
            950,
            1100,
            1500,
            1800
          ],
          [
            910,
            1200,
            1120,
            1130,
            1900,
            2000
          ]
        ],
        "expected": 3
      },
      {
        "args": [
          [
            900,
            1100,
            1235
          ],
          [
            1000,
            1200,
            1240
          ]
        ],
        "expected": 1
      },
      {
        "args": [
          [
            100,
            200,
            200
          ],
          [
            200,
            300,
            250
          ]
        ],
        "expected": 3
      },
      {
        "args": [
          [],
          []
        ],
        "expected": 0
      }
    ]
  },
  {
    "id": "prob_068",
    "title": "Courier Incentive Units",
    "difficulty": "Medium",
    "category": "Greedy",
    "fnName": "minBonusUnits",
    "prompt": "Given an integer array `ratings` of courier scores standing in a line, every courier gets at least 1 bonus unit, and any courier with a strictly higher rating than an adjacent neighbor must receive strictly more units than that neighbor. Return the minimum total bonus units required.",
    "examples": [
      {
        "input": "[[1,0,2]]",
        "output": "5"
      }
    ],
    "starterPy": "def minBonusUnits(ratings):\n    # Return result\n    pass\n",
    "starterJs": "function minBonusUnits(ratings) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            1,
            0,
            2
          ]
        ],
        "expected": 5
      },
      {
        "args": [
          [
            1,
            2,
            2
          ]
        ],
        "expected": 4
      },
      {
        "args": [
          [
            1,
            3,
            4,
            5,
            2
          ]
        ],
        "expected": 11
      },
      {
        "args": [
          [
            5
          ]
        ],
        "expected": 1
      }
    ]
  },
  {
    "id": "prob_069",
    "title": "EV Battery Swap Hops",
    "difficulty": "Medium",
    "category": "Greedy",
    "fnName": "minChargingHops",
    "prompt": "Given an integer array `reach` where `reach[i]` is the maximum forward jump distance from station `i`, return the minimum number of hops to reach index `reach.length - 1` starting from index `0`. Return `-1` if the last index is unreachable.",
    "examples": [
      {
        "input": "[[2,3,1,1,4]]",
        "output": "2"
      }
    ],
    "starterPy": "def minChargingHops(reach):\n    # Return result\n    pass\n",
    "starterJs": "function minChargingHops(reach) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            2,
            3,
            1,
            1,
            4
          ]
        ],
        "expected": 2
      },
      {
        "args": [
          [
            2,
            3,
            0,
            1,
            4
          ]
        ],
        "expected": 2
      },
      {
        "args": [
          [
            3,
            2,
            1,
            0,
            4
          ]
        ],
        "expected": -1
      },
      {
        "args": [
          [
            0
          ]
        ],
        "expected": 0
      }
    ]
  },
  {
    "id": "prob_070",
    "title": "Ration Counter Wait Time",
    "difficulty": "Medium",
    "category": "Queues",
    "fnName": "lastPersonWaitTime",
    "prompt": "A queue of `n` citizens each hold `tickets[i]` requests, and citizen `k` (`0 <= k < n`) is waiting. Each second, the front citizen resolves 1 ticket and, if any remain, goes to the back of the queue. Return total seconds until citizen `k` finishes all their tickets.",
    "examples": [
      {
        "input": "[[2,3,2],2]",
        "output": "6"
      }
    ],
    "starterPy": "def lastPersonWaitTime(tickets, k):\n    # Return result\n    pass\n",
    "starterJs": "function lastPersonWaitTime(tickets, k) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            2,
            3,
            2
          ],
          2
        ],
        "expected": 6
      },
      {
        "args": [
          [
            5,
            1,
            1,
            1
          ],
          0
        ],
        "expected": 8
      },
      {
        "args": [
          [
            1,
            4,
            2,
            3
          ],
          1
        ],
        "expected": 10
      },
      {
        "args": [
          [
            3
          ],
          0
        ],
        "expected": 3
      }
    ]
  },
  {
    "id": "prob_071",
    "title": "Grid Peak Demand Window",
    "difficulty": "Medium",
    "category": "Queues",
    "fnName": "windowMaxLoad",
    "prompt": "Given an integer array `loads` of hourly power demands and a window size `k` (`1 <= k <= loads.length`), return an array containing the maximum load within each contiguous window of length `k` from left to right.",
    "examples": [
      {
        "input": "[[1,3,-1,-3,5,3,6,7],3]",
        "output": "[3,3,5,5,6,7]"
      }
    ],
    "starterPy": "def windowMaxLoad(loads, k):\n    # Return result\n    pass\n",
    "starterJs": "function windowMaxLoad(loads, k) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            1,
            3,
            -1,
            -3,
            5,
            3,
            6,
            7
          ],
          3
        ],
        "expected": [
          3,
          3,
          5,
          5,
          6,
          7
        ]
      },
      {
        "args": [
          [
            9,
            11
          ],
          2
        ],
        "expected": [
          11
        ]
      },
      {
        "args": [
          [
            4,
            2,
            12,
            3
          ],
          1
        ],
        "expected": [
          4,
          2,
          12,
          3
        ]
      },
      {
        "args": [
          [
            7,
            6,
            5,
            4
          ],
          2
        ],
        "expected": [
          7,
          6,
          5
        ]
      }
    ]
  },
  {
    "id": "prob_072",
    "title": "Gateway Sliding Rate Limiter",
    "difficulty": "Medium",
    "category": "Queues",
    "fnName": "countAcceptedPackets",
    "prompt": "Given a non-decreasing array `timestamps` (in ms) of incoming requests, `windowMs`, and `maxPerWindow`, inspect each packet in order and accept it only if strictly fewer than `maxPerWindow` already-accepted packets fall in `[t - windowMs + 1, t]`. Return the total accepted count.",
    "examples": [
      {
        "input": "[[1,2,3,4,10,11],5,2]",
        "output": "4"
      }
    ],
    "starterPy": "def countAcceptedPackets(timestamps, windowMs, maxPerWindow):\n    # Return result\n    pass\n",
    "starterJs": "function countAcceptedPackets(timestamps, windowMs, maxPerWindow) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            1,
            2,
            3,
            4,
            10,
            11
          ],
          5,
          2
        ],
        "expected": 4
      },
      {
        "args": [
          [
            100,
            100,
            100
          ],
          10,
          1
        ],
        "expected": 1
      },
      {
        "args": [
          [
            0,
            5,
            10,
            15
          ],
          5,
          1
        ],
        "expected": 4
      },
      {
        "args": [
          [
            1,
            2,
            3,
            6,
            7
          ],
          5,
          2
        ],
        "expected": 4
      }
    ]
  },
  {
    "id": "prob_073",
    "title": "Binary Tree Level Sums",
    "difficulty": "Medium",
    "category": "Trees/Graphs",
    "fnName": "levelOrderSums",
    "prompt": "Given a binary tree represented as nested arrays `[val, left, right]` (or `null` for an empty node), return an array of integer sums of node values at each depth from root to leaves. Return `[]` when `root` is `null`.",
    "examples": [
      {
        "input": "[[3,[9,null,null],[20,[15,null,null],[7,null,null]]]]",
        "output": "[3,29,22]"
      }
    ],
    "starterPy": "def levelOrderSums(root):\n    # Return result\n    pass\n",
    "starterJs": "function levelOrderSums(root) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            3,
            [
              9,
              null,
              null
            ],
            [
              20,
              [
                15,
                null,
                null
              ],
              [
                7,
                null,
                null
              ]
            ]
          ]
        ],
        "expected": [
          3,
          29,
          22
        ]
      },
      {
        "args": [
          null
        ],
        "expected": []
      },
      {
        "args": [
          [
            5,
            [
              2,
              [
                1,
                null,
                null
              ],
              null
            ],
            null
          ]
        ],
        "expected": [
          5,
          2,
          1
        ]
      },
      {
        "args": [
          [
            10,
            null,
            null
          ]
        ],
        "expected": [
          10
        ]
      }
    ]
  },
  {
    "id": "prob_074",
    "title": "Connected Transport Zones",
    "difficulty": "Medium",
    "category": "Trees/Graphs",
    "fnName": "countConnectedZones",
    "prompt": "Given `n` transit hubs (`0` to `n - 1`) and an undirected edge list `roads` of `[u, v]` pairs, return the number of connected components (independent zones) in the network.",
    "examples": [
      {
        "input": "[5,[[0,1],[1,2],[3,4]]]",
        "output": "2"
      }
    ],
    "starterPy": "def countConnectedZones(n, roads):\n    # Return result\n    pass\n",
    "starterJs": "function countConnectedZones(n, roads) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          5,
          [
            [
              0,
              1
            ],
            [
              1,
              2
            ],
            [
              3,
              4
            ]
          ]
        ],
        "expected": 2
      },
      {
        "args": [
          4,
          []
        ],
        "expected": 4
      },
      {
        "args": [
          4,
          [
            [
              0,
              1
            ],
            [
              1,
              2
            ],
            [
              2,
              3
            ],
            [
              3,
              0
            ]
          ]
        ],
        "expected": 1
      },
      {
        "args": [
          0,
          []
        ],
        "expected": 0
      }
    ]
  },
  {
    "id": "prob_075",
    "title": "Two-Shift Conflict Roster",
    "difficulty": "Medium",
    "category": "Trees/Graphs",
    "fnName": "canSplitTwoShifts",
    "prompt": "Given `n` workers (`0` to `n - 1`) and an undirected array `conflicts` of `[u, v]` pairs who cannot share a shift, return `true` if all workers can be partitioned into two shifts with zero conflicts, and `false` otherwise.",
    "examples": [
      {
        "input": "[4,[[0,1],[1,2],[2,3],[3,0]]]",
        "output": "true"
      }
    ],
    "starterPy": "def canSplitTwoShifts(n, conflicts):\n    # Return result\n    pass\n",
    "starterJs": "function canSplitTwoShifts(n, conflicts) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          4,
          [
            [
              0,
              1
            ],
            [
              1,
              2
            ],
            [
              2,
              3
            ],
            [
              3,
              0
            ]
          ]
        ],
        "expected": true
      },
      {
        "args": [
          3,
          [
            [
              0,
              1
            ],
            [
              1,
              2
            ],
            [
              2,
              0
            ]
          ]
        ],
        "expected": false
      },
      {
        "args": [
          5,
          [
            [
              0,
              2
            ],
            [
              1,
              3
            ]
          ]
        ],
        "expected": true
      },
      {
        "args": [
          1,
          []
        ],
        "expected": true
      }
    ]
  },
  {
    "id": "prob_076",
    "title": "Lowest Common Hub in Tree",
    "difficulty": "Medium",
    "category": "Trees/Graphs",
    "fnName": "lowestCommonAncestorVal",
    "prompt": "Given a binary tree with unique integer node values encoded as `[val, left, right]` (or `null`), and two integers `p` and `q` guaranteed to exist in the tree, return the integer value of their lowest common ancestor.",
    "examples": [
      {
        "input": "[[3,[5,[6,null,null],[2,[7,null,null],[4,null,null]]],[1,[0,null,null],[8,null,null]]],5,1]",
        "output": "3"
      }
    ],
    "starterPy": "def lowestCommonAncestorVal(root, p, q):\n    # Return result\n    pass\n",
    "starterJs": "function lowestCommonAncestorVal(root, p, q) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            3,
            [
              5,
              [
                6,
                null,
                null
              ],
              [
                2,
                [
                  7,
                  null,
                  null
                ],
                [
                  4,
                  null,
                  null
                ]
              ]
            ],
            [
              1,
              [
                0,
                null,
                null
              ],
              [
                8,
                null,
                null
              ]
            ]
          ],
          5,
          1
        ],
        "expected": 3
      },
      {
        "args": [
          [
            3,
            [
              5,
              [
                6,
                null,
                null
              ],
              [
                2,
                [
                  7,
                  null,
                  null
                ],
                [
                  4,
                  null,
                  null
                ]
              ]
            ],
            [
              1,
              [
                0,
                null,
                null
              ],
              [
                8,
                null,
                null
              ]
            ]
          ],
          5,
          4
        ],
        "expected": 5
      },
      {
        "args": [
          [
            1,
            [
              2,
              null,
              null
            ],
            [
              3,
              null,
              null
            ]
          ],
          2,
          3
        ],
        "expected": 1
      },
      {
        "args": [
          [
            10,
            [
              20,
              [
                30,
                null,
                null
              ],
              null
            ],
            null
          ],
          20,
          30
        ],
        "expected": 20
      }
    ]
  },
  {
    "id": "prob_077",
    "title": "Canal Irrigation Knapsack",
    "difficulty": "Hard",
    "category": "Dynamic Programming",
    "fnName": "maxIrrigationYield",
    "prompt": "Given integer water `capacity` and equal-length integer arrays `volumes` and `yields` for `n` canal projects (each selectable at most once), return the maximum total yield without exceeding `capacity`.",
    "examples": [
      {
        "input": "[7,[1,3,4,5],[1,4,5,7]]",
        "output": "9"
      }
    ],
    "starterPy": "def maxIrrigationYield(capacity, volumes, yields):\n    # Return result\n    pass\n",
    "starterJs": "function maxIrrigationYield(capacity, volumes, yields) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          7,
          [
            1,
            3,
            4,
            5
          ],
          [
            1,
            4,
            5,
            7
          ]
        ],
        "expected": 9
      },
      {
        "args": [
          5,
          [
            6,
            7
          ],
          [
            10,
            20
          ]
        ],
        "expected": 0
      },
      {
        "args": [
          10,
          [
            2,
            3,
            5,
            5
          ],
          [
            10,
            15,
            25,
            30
          ]
        ],
        "expected": 55
      },
      {
        "args": [
          0,
          [
            1,
            2
          ],
          [
            5,
            10
          ]
        ],
        "expected": 0
      }
    ]
  },
  {
    "id": "prob_078",
    "title": "Weighted Route Code Edit Cost",
    "difficulty": "Hard",
    "category": "Dynamic Programming",
    "fnName": "minWaypointEditCost",
    "prompt": "Given two route strings `source` and `target`, inserting a character costs 2, deleting a character costs 2, and replacing a mismatched character costs 3. Return the minimum total cost to transform `source` into `target`.",
    "examples": [
      {
        "input": "[\"DEL\",\"MUM\"]",
        "output": "9"
      }
    ],
    "starterPy": "def minWaypointEditCost(source, target):\n    # Return result\n    pass\n",
    "starterJs": "function minWaypointEditCost(source, target) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          "DEL",
          "MUM"
        ],
        "expected": 9
      },
      {
        "args": [
          "BLR",
          "BLR"
        ],
        "expected": 0
      },
      {
        "args": [
          "PUNE",
          "PUN"
        ],
        "expected": 2
      },
      {
        "args": [
          "CAT",
          "CUTS"
        ],
        "expected": 5
      }
    ]
  },
  {
    "id": "prob_079",
    "title": "Toll Matrix Diagonal Path",
    "difficulty": "Hard",
    "category": "Dynamic Programming",
    "fnName": "minTollPathSum",
    "prompt": "Given a non-empty `m x n` grid `tolls` of non-negative integers, start at `(0, 0)` and move right, down, or diagonally down-right by 1 step until reaching `(m - 1, n - 1)`. Return the minimum total toll sum along a valid path.",
    "examples": [
      {
        "input": "[[[1,3,1],[1,5,1],[4,2,1]]]",
        "output": "5"
      }
    ],
    "starterPy": "def minTollPathSum(tolls):\n    # Return result\n    pass\n",
    "starterJs": "function minTollPathSum(tolls) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            [
              1,
              3,
              1
            ],
            [
              1,
              5,
              1
            ],
            [
              4,
              2,
              1
            ]
          ]
        ],
        "expected": 5
      },
      {
        "args": [
          [
            [
              5,
              10
            ],
            [
              10,
              2
            ]
          ]
        ],
        "expected": 7
      },
      {
        "args": [
          [
            [
              3
            ]
          ]
        ],
        "expected": 3
      },
      {
        "args": [
          [
            [
              2,
              4,
              8
            ],
            [
              1,
              9,
              3
            ]
          ]
        ],
        "expected": 9
      }
    ]
  },
  {
    "id": "prob_080",
    "title": "Circular Bazaar Stall Profit",
    "difficulty": "Hard",
    "category": "Dynamic Programming",
    "fnName": "maxCircularStallProfit",
    "prompt": "Stalls arranged around a circular bazaar yield `profits[i]` daily, and no two adjacent stalls (including first and last) can both be leased. Return the maximum total daily profit achievable.",
    "examples": [
      {
        "input": "[[2,3,2]]",
        "output": "3"
      }
    ],
    "starterPy": "def maxCircularStallProfit(profits):\n    # Return result\n    pass\n",
    "starterJs": "function maxCircularStallProfit(profits) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            2,
            3,
            2
          ]
        ],
        "expected": 3
      },
      {
        "args": [
          [
            1,
            2,
            3,
            1
          ]
        ],
        "expected": 4
      },
      {
        "args": [
          [
            5
          ]
        ],
        "expected": 5
      },
      {
        "args": [
          [
            6,
            7,
            1,
            3,
            8,
            2,
            4
          ]
        ],
        "expected": 19
      }
    ]
  },
  {
    "id": "prob_081",
    "title": "Longest Bitonic Ridge Trail",
    "difficulty": "Hard",
    "category": "Dynamic Programming",
    "fnName": "longestBitonicRidge",
    "prompt": "Given an integer array `heights` of trail checkpoint elevations, return the length of the longest subsequence that strictly increases up to a peak and then strictly decreases (purely increasing or purely decreasing subsequences are also valid).",
    "examples": [
      {
        "input": "[[1,11,2,10,4,5,2,1]]",
        "output": "6"
      }
    ],
    "starterPy": "def longestBitonicRidge(heights):\n    # Return result\n    pass\n",
    "starterJs": "function longestBitonicRidge(heights) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            1,
            11,
            2,
            10,
            4,
            5,
            2,
            1
          ]
        ],
        "expected": 6
      },
      {
        "args": [
          [
            12,
            11,
            40,
            5,
            3,
            1
          ]
        ],
        "expected": 5
      },
      {
        "args": [
          [
            1,
            2,
            3,
            4
          ]
        ],
        "expected": 4
      },
      {
        "args": [
          []
        ],
        "expected": 0
      }
    ]
  },
  {
    "id": "prob_082",
    "title": "Festival Garland Palindrome Cuts",
    "difficulty": "Hard",
    "category": "Dynamic Programming",
    "fnName": "minPalindromeCuts",
    "prompt": "Given a string `ribbon`, partition it into contiguous substrings such that every substring is a palindrome. Return the minimum number of cuts needed (`0` if the entire string is already a palindrome or empty).",
    "examples": [
      {
        "input": "[\"aab\"]",
        "output": "1"
      }
    ],
    "starterPy": "def minPalindromeCuts(ribbon):\n    # Return result\n    pass\n",
    "starterJs": "function minPalindromeCuts(ribbon) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          "aab"
        ],
        "expected": 1
      },
      {
        "args": [
          "racecar"
        ],
        "expected": 0
      },
      {
        "args": [
          "abcbd"
        ],
        "expected": 2
      },
      {
        "args": [
          "abcd"
        ],
        "expected": 3
      }
    ]
  },
  {
    "id": "prob_083",
    "title": "Express Freight Shortest Cost",
    "difficulty": "Hard",
    "category": "Graph Shortest Paths/Topo Sort",
    "fnName": "shortestFreightCost",
    "prompt": "Given `n` depots (`0` to `n - 1`), directed weighted edges `[u, v, cost]` in `routes` with non-negative costs, and `src`, `dst`, return the minimum cost to send freight from `src` to `dst`, or `-1` if unreachable.",
    "examples": [
      {
        "input": "[4,[[0,1,4],[0,2,1],[2,1,2],[1,3,1],[2,3,5]],0,3]",
        "output": "4"
      }
    ],
    "starterPy": "def shortestFreightCost(n, routes, src, dst):\n    # Return result\n    pass\n",
    "starterJs": "function shortestFreightCost(n, routes, src, dst) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          4,
          [
            [
              0,
              1,
              4
            ],
            [
              0,
              2,
              1
            ],
            [
              2,
              1,
              2
            ],
            [
              1,
              3,
              1
            ],
            [
              2,
              3,
              5
            ]
          ],
          0,
          3
        ],
        "expected": 4
      },
      {
        "args": [
          3,
          [
            [
              0,
              1,
              5
            ]
          ],
          0,
          2
        ],
        "expected": -1
      },
      {
        "args": [
          3,
          [
            [
              0,
              1,
              2
            ],
            [
              1,
              2,
              3
            ]
          ],
          1,
          1
        ],
        "expected": 0
      },
      {
        "args": [
          5,
          [
            [
              0,
              1,
              10
            ],
            [
              0,
              3,
              3
            ],
            [
              3,
              1,
              4
            ],
            [
              1,
              4,
              2
            ],
            [
              3,
              2,
              8
            ],
            [
              2,
              4,
              1
            ]
          ],
          0,
          4
        ],
        "expected": 9
      }
    ]
  },
  {
    "id": "prob_084",
    "title": "Lexicographical Build Order",
    "difficulty": "Hard",
    "category": "Graph Shortest Paths/Topo Sort",
    "fnName": "lexSmallestBuildOrder",
    "prompt": "Given `n` modules (`0` to `n - 1`) and prerequisite edges `[prereq, mod]` in `deps`, return the lexicographically smallest valid topological build order as an array of length `n`, or `[]` if a dependency cycle exists.",
    "examples": [
      {
        "input": "[4,[[2,0],[3,1],[1,0]]]",
        "output": "[2,3,1,0]"
      }
    ],
    "starterPy": "def lexSmallestBuildOrder(n, deps):\n    # Return result\n    pass\n",
    "starterJs": "function lexSmallestBuildOrder(n, deps) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          4,
          [
            [
              2,
              0
            ],
            [
              3,
              1
            ],
            [
              1,
              0
            ]
          ]
        ],
        "expected": [
          2,
          3,
          1,
          0
        ]
      },
      {
        "args": [
          3,
          [
            [
              0,
              1
            ],
            [
              1,
              2
            ],
            [
              2,
              0
            ]
          ]
        ],
        "expected": []
      },
      {
        "args": [
          3,
          []
        ],
        "expected": [
          0,
          1,
          2
        ]
      },
      {
        "args": [
          5,
          [
            [
              4,
              2
            ],
            [
              2,
              0
            ],
            [
              3,
              1
            ]
          ]
        ],
        "expected": [
          3,
          1,
          4,
          2,
          0
        ]
      }
    ]
  },
  {
    "id": "prob_085",
    "title": "Budget Flights With Max Layovers",
    "difficulty": "Hard",
    "category": "Graph Shortest Paths/Topo Sort",
    "fnName": "cheapestRouteWithStops",
    "prompt": "Given `n` airports (`0` to `n - 1`), directed flights `[u, v, price]`, origin `src`, destination `dst`, and integer `maxStops` (maximum intermediate airports), return the lowest price from `src` to `dst` using at most `maxStops` layovers, or `-1` if impossible.",
    "examples": [
      {
        "input": "[4,[[0,1,100],[1,2,100],[2,0,100],[1,3,600],[2,3,200]],0,3,1]",
        "output": "700"
      }
    ],
    "starterPy": "def cheapestRouteWithStops(n, flights, src, dst, maxStops):\n    # Return result\n    pass\n",
    "starterJs": "function cheapestRouteWithStops(n, flights, src, dst, maxStops) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          4,
          [
            [
              0,
              1,
              100
            ],
            [
              1,
              2,
              100
            ],
            [
              2,
              0,
              100
            ],
            [
              1,
              3,
              600
            ],
            [
              2,
              3,
              200
            ]
          ],
          0,
          3,
          1
        ],
        "expected": 700
      },
      {
        "args": [
          4,
          [
            [
              0,
              1,
              100
            ],
            [
              1,
              2,
              100
            ],
            [
              2,
              0,
              100
            ],
            [
              1,
              3,
              600
            ],
            [
              2,
              3,
              200
            ]
          ],
          0,
          3,
          2
        ],
        "expected": 400
      },
      {
        "args": [
          3,
          [
            [
              0,
              1,
              100
            ],
            [
              1,
              2,
              100
            ],
            [
              0,
              2,
              500
            ]
          ],
          0,
          2,
          0
        ],
        "expected": 500
      },
      {
        "args": [
          3,
          [
            [
              0,
              1,
              50
            ]
          ],
          0,
          2,
          1
        ],
        "expected": -1
      }
    ]
  },
  {
    "id": "prob_086",
    "title": "Parallel Build Critical Path",
    "difficulty": "Hard",
    "category": "Graph Shortest Paths/Topo Sort",
    "fnName": "criticalProjectDuration",
    "prompt": "A project has `n` tasks (`0` to `n - 1`) with positive durations `durations[i]` and dependency edges `[u, v]` in `deps` (`u` must finish before `v` starts). With unlimited parallel workers, return the minimum total time to finish all tasks, or `-1` if a cycle exists.",
    "examples": [
      {
        "input": "[[3,2,5,4],[[0,2],[1,2],[2,3]]]",
        "output": "12"
      }
    ],
    "starterPy": "def criticalProjectDuration(durations, deps):\n    # Return result\n    pass\n",
    "starterJs": "function criticalProjectDuration(durations, deps) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            3,
            2,
            5,
            4
          ],
          [
            [
              0,
              2
            ],
            [
              1,
              2
            ],
            [
              2,
              3
            ]
          ]
        ],
        "expected": 12
      },
      {
        "args": [
          [
            5,
            3,
            2
          ],
          [
            [
              0,
              1
            ],
            [
              1,
              0
            ]
          ]
        ],
        "expected": -1
      },
      {
        "args": [
          [
            4,
            8,
            6
          ],
          []
        ],
        "expected": 8
      },
      {
        "args": [
          [
            2,
            4,
            3,
            1,
            5
          ],
          [
            [
              0,
              1
            ],
            [
              0,
              2
            ],
            [
              1,
              3
            ],
            [
              2,
              4
            ],
            [
              3,
              4
            ]
          ]
        ],
        "expected": 12
      }
    ]
  },
  {
    "id": "prob_087",
    "title": "Flood Ridge Escape Height",
    "difficulty": "Hard",
    "category": "Graph Shortest Paths/Topo Sort",
    "fnName": "minMaxElevationPath",
    "prompt": "Given an `n x n` grid `elev` of non-negative heights, find a 4-directional path from `(0, 0)` to `(n - 1, n - 1)` that minimizes the maximum elevation visited along the path (including both endpoints). Return that minimum possible peak elevation.",
    "examples": [
      {
        "input": "[[[0,2],[1,3]]]",
        "output": "3"
      }
    ],
    "starterPy": "def minMaxElevationPath(elev):\n    # Return result\n    pass\n",
    "starterJs": "function minMaxElevationPath(elev) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            [
              0,
              2
            ],
            [
              1,
              3
            ]
          ]
        ],
        "expected": 3
      },
      {
        "args": [
          [
            [
              0,
              1,
              2,
              3,
              4
            ],
            [
              24,
              23,
              22,
              21,
              5
            ],
            [
              12,
              13,
              14,
              15,
              16
            ],
            [
              11,
              17,
              18,
              19,
              20
            ],
            [
              10,
              9,
              8,
              7,
              6
            ]
          ]
        ],
        "expected": 16
      },
      {
        "args": [
          [
            [
              5,
              8,
              2
            ],
            [
              3,
              9,
              1
            ],
            [
              4,
              2,
              6
            ]
          ]
        ],
        "expected": 6
      },
      {
        "args": [
          [
            [
              7
            ]
          ]
        ],
        "expected": 7
      }
    ]
  },
  {
    "id": "prob_088",
    "title": "Unique Budget Item Combos",
    "difficulty": "Hard",
    "category": "Backtracking",
    "fnName": "uniqueBudgetCombos",
    "prompt": "Given an array of positive integers `costs` (each index usable at most once, duplicates allowed) and a `target` sum, return all unique combinations summing to `target`. Sort each combination ascending and the outer array lexicographically.",
    "examples": [
      {
        "input": "[[10,1,2,7,6,1,5],8]",
        "output": "[[1,1,6],[1,2,5],[1,7],[2,6]]"
      }
    ],
    "starterPy": "def uniqueBudgetCombos(costs, target):\n    # Return result\n    pass\n",
    "starterJs": "function uniqueBudgetCombos(costs, target) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            10,
            1,
            2,
            7,
            6,
            1,
            5
          ],
          8
        ],
        "expected": [
          [
            1,
            1,
            6
          ],
          [
            1,
            2,
            5
          ],
          [
            1,
            7
          ],
          [
            2,
            6
          ]
        ]
      },
      {
        "args": [
          [
            2,
            5,
            2,
            1,
            2
          ],
          5
        ],
        "expected": [
          [
            1,
            2,
            2
          ],
          [
            5
          ]
        ]
      },
      {
        "args": [
          [
            3,
            4
          ],
          2
        ],
        "expected": []
      },
      {
        "args": [
          [
            2,
            2,
            2
          ],
          4
        ],
        "expected": [
          [
            2,
            2
          ]
        ]
      }
    ]
  },
  {
    "id": "prob_089",
    "title": "Signal Grid Word Tracer",
    "difficulty": "Hard",
    "category": "Backtracking",
    "fnName": "existsSignalPath",
    "prompt": "Given an `m x n` matrix `board` of single-character strings and a non-empty string `word`, return `true` if `word` can be formed by sequentially moving to 4-adjacent cells without revisiting any cell in the path, and `false` otherwise.",
    "examples": [
      {
        "input": "[[[\"A\",\"B\",\"C\",\"E\"],[\"S\",\"F\",\"C\",\"S\"],[\"A\",\"D\",\"E\",\"E\"]],\"ABCCED\"]",
        "output": "true"
      }
    ],
    "starterPy": "def existsSignalPath(board, word):\n    # Return result\n    pass\n",
    "starterJs": "function existsSignalPath(board, word) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            [
              "A",
              "B",
              "C",
              "E"
            ],
            [
              "S",
              "F",
              "C",
              "S"
            ],
            [
              "A",
              "D",
              "E",
              "E"
            ]
          ],
          "ABCCED"
        ],
        "expected": true
      },
      {
        "args": [
          [
            [
              "A",
              "B",
              "C",
              "E"
            ],
            [
              "S",
              "F",
              "C",
              "S"
            ],
            [
              "A",
              "D",
              "E",
              "E"
            ]
          ],
          "ABCB"
        ],
        "expected": false
      },
      {
        "args": [
          [
            [
              "K",
              "O",
              "T"
            ],
            [
              "A",
              "I",
              "L"
            ]
          ],
          "KOIL"
        ],
        "expected": true
      },
      {
        "args": [
          [
            [
              "X"
            ]
          ],
          "X"
        ],
        "expected": true
      }
    ]
  },
  {
    "id": "prob_090",
    "title": "Blocked Grid N-Towers",
    "difficulty": "Hard",
    "category": "Backtracking",
    "fnName": "countSafeTowerLayouts",
    "prompt": "On an `n x n` survey grid where coordinates in `blocked` (`[[r, c], ...]`) cannot host a tower, count the number of valid ways to place `n` towers so no two share a row, column, or diagonal.",
    "examples": [
      {
        "input": "[4,[]]",
        "output": "2"
      }
    ],
    "starterPy": "def countSafeTowerLayouts(n, blocked):\n    # Return result\n    pass\n",
    "starterJs": "function countSafeTowerLayouts(n, blocked) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          4,
          []
        ],
        "expected": 2
      },
      {
        "args": [
          4,
          [
            [
              0,
              1
            ]
          ]
        ],
        "expected": 1
      },
      {
        "args": [
          5,
          [
            [
              0,
              0
            ],
            [
              2,
              2
            ]
          ]
        ],
        "expected": 6
      },
      {
        "args": [
          1,
          [
            [
              0,
              0
            ]
          ]
        ],
        "expected": 0
      }
    ]
  },
  {
    "id": "prob_091",
    "title": "Valid IPv4 Relay Splitting",
    "difficulty": "Hard",
    "category": "Backtracking",
    "fnName": "restoreRelayAddresses",
    "prompt": "Given a digit string `digits`, return all valid IPv4 address strings formed by inserting three dots between digits (each octet in `0..255` with no leading zeros like `01`). Return the list sorted lexicographically.",
    "examples": [
      {
        "input": "[\"25525511135\"]",
        "output": "[\"255.255.11.135\",\"255.255.111.35\"]"
      }
    ],
    "starterPy": "def restoreRelayAddresses(digits):\n    # Return result\n    pass\n",
    "starterJs": "function restoreRelayAddresses(digits) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          "25525511135"
        ],
        "expected": [
          "255.255.11.135",
          "255.255.111.35"
        ]
      },
      {
        "args": [
          "0000"
        ],
        "expected": [
          "0.0.0.0"
        ]
      },
      {
        "args": [
          "101023"
        ],
        "expected": [
          "1.0.10.23",
          "1.0.102.3",
          "10.1.0.23",
          "10.10.2.3",
          "101.0.2.3"
        ]
      },
      {
        "args": [
          "333333333333"
        ],
        "expected": []
      }
    ]
  },
  {
    "id": "prob_092",
    "title": "Balanced Shift Brackets",
    "difficulty": "Hard",
    "category": "Backtracking",
    "fnName": "generateShiftBrackets",
    "prompt": "Given a non-negative integer `pairs`, return all valid well-formed parenthesis strings consisting of `pairs` pairs of `(` and `)` sorted lexicographically.",
    "examples": [
      {
        "input": "[3]",
        "output": "[\"((()))\",\"(()())\",\"(())()\",\"()(())\",\"()()()\"]"
      }
    ],
    "starterPy": "def generateShiftBrackets(pairs):\n    # Return result\n    pass\n",
    "starterJs": "function generateShiftBrackets(pairs) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          3
        ],
        "expected": [
          "((()))",
          "(()())",
          "(())()",
          "()(())",
          "()()()"
        ]
      },
      {
        "args": [
          1
        ],
        "expected": [
          "()"
        ]
      },
      {
        "args": [
          2
        ],
        "expected": [
          "(())",
          "()()"
        ]
      },
      {
        "args": [
          0
        ],
        "expected": [
          ""
        ]
      }
    ]
  },
  {
    "id": "prob_093",
    "title": "Trie Directory Query Engine",
    "difficulty": "Hard",
    "category": "Tries/Parsing",
    "fnName": "trieQueryMatches",
    "prompt": "Initialize a Trie with every word in `words` (preserving insertion counts), then execute `queries` in order where each query is `[\"insert\", w]`, `[\"countPrefix\", p]`, or `[\"exists\", w]`. Return an array of results for `countPrefix` (integer) and `exists` (boolean) queries.",
    "examples": [
      {
        "input": "[[\"pune\",\"puri\",\"patna\"],[[\"countPrefix\",\"pu\"],[\"exists\",\"pun\"],[\"insert\",\"pun\"],[\"exists\",\"pun\"],[\"countPrefix\",\"pu\"]]]",
        "output": "[2,false,true,3]"
      }
    ],
    "starterPy": "def trieQueryMatches(words, queries):\n    # Return result\n    pass\n",
    "starterJs": "function trieQueryMatches(words, queries) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            "pune",
            "puri",
            "patna"
          ],
          [
            [
              "countPrefix",
              "pu"
            ],
            [
              "exists",
              "pun"
            ],
            [
              "insert",
              "pun"
            ],
            [
              "exists",
              "pun"
            ],
            [
              "countPrefix",
              "pu"
            ]
          ]
        ],
        "expected": [
          2,
          false,
          true,
          3
        ]
      },
      {
        "args": [
          [
            "app",
            "app"
          ],
          [
            [
              "countPrefix",
              "ap"
            ],
            [
              "exists",
              "apple"
            ],
            [
              "countPrefix",
              "z"
            ]
          ]
        ],
        "expected": [
          2,
          false,
          0
        ]
      },
      {
        "args": [
          [],
          [
            [
              "exists",
              "a"
            ],
            [
              "insert",
              "ab"
            ],
            [
              "countPrefix",
              "a"
            ]
          ]
        ],
        "expected": [
          false,
          1
        ]
      },
      {
        "args": [
          [
            "chai",
            "chapati",
            "chana"
          ],
          [
            [
              "countPrefix",
              "cha"
            ],
            [
              "exists",
              "chai"
            ]
          ]
        ],
        "expected": [
          3,
          true
        ]
      }
    ]
  },
  {
    "id": "prob_094",
    "title": "Wildcard Vocabulary Matcher",
    "difficulty": "Hard",
    "category": "Tries/Parsing",
    "fnName": "matchWildcardPatterns",
    "prompt": "Given an array of lowercase words `vocab` and an array of `patterns` where `.` matches any single character, build a Trie over `vocab` and return an array of booleans indicating whether each pattern matches at least one word in `vocab`.",
    "examples": [
      {
        "input": "[[\"bad\",\"dad\",\"mad\"],[\"pad\",\"bad\",\".ad\",\"b..\",\"b...\"]]",
        "output": "[false,true,true,true,false]"
      }
    ],
    "starterPy": "def matchWildcardPatterns(vocab, patterns):\n    # Return result\n    pass\n",
    "starterJs": "function matchWildcardPatterns(vocab, patterns) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            "bad",
            "dad",
            "mad"
          ],
          [
            "pad",
            "bad",
            ".ad",
            "b..",
            "b..."
          ]
        ],
        "expected": [
          false,
          true,
          true,
          true,
          false
        ]
      },
      {
        "args": [
          [
            "tea",
            "ten",
            "to"
          ],
          [
            "t.",
            "t..",
            "..."
          ]
        ],
        "expected": [
          true,
          true,
          true
        ]
      },
      {
        "args": [
          [],
          [
            "a",
            "."
          ]
        ],
        "expected": [
          false,
          false
        ]
      },
      {
        "args": [
          [
            "goa",
            "gaya"
          ],
          [
            "g.a",
            "g..a",
            "...."
          ]
        ],
        "expected": [
          true,
          true,
          true
        ]
      }
    ]
  },
  {
    "id": "prob_095",
    "title": "Nested Config Arithmetic Parser",
    "difficulty": "Hard",
    "category": "Tries/Parsing",
    "fnName": "evalConfigExpr",
    "prompt": "Parse and evaluate an arithmetic expression string `expr` containing non-negative integers, `+`, `-`, `*`, `(`, `)`, and spaces, honoring standard precedence (`*` before `+`/`-`) and nested parentheses. Return the integer result.",
    "examples": [
      {
        "input": "[\"2 + 3 * (4 - 1)\"]",
        "output": "11"
      }
    ],
    "starterPy": "def evalConfigExpr(expr):\n    # Return result\n    pass\n",
    "starterJs": "function evalConfigExpr(expr) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          "2 + 3 * (4 - 1)"
        ],
        "expected": 11
      },
      {
        "args": [
          "(10 + 2) * (5 - 3) + 4"
        ],
        "expected": 28
      },
      {
        "args": [
          "100 - 20 * 3 - 10"
        ],
        "expected": 30
      },
      {
        "args": [
          "((7))"
        ],
        "expected": 7
      }
    ]
  },
  {
    "id": "prob_096",
    "title": "Nested Template Expander",
    "difficulty": "Hard",
    "category": "Tries/Parsing",
    "fnName": "decodeRunLengthTemplate",
    "prompt": "Decode a nested multiplier template string `tmpl` where every `k[sub]` pattern repeats `sub` `k` times (`k` is a positive integer, and plain letters pass through unchanged). Return the fully expanded string.",
    "examples": [
      {
        "input": "[\"3[a2[b]]\"]",
        "output": "\"abbabbabb\""
      }
    ],
    "starterPy": "def decodeRunLengthTemplate(tmpl):\n    # Return result\n    pass\n",
    "starterJs": "function decodeRunLengthTemplate(tmpl) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          "3[a2[b]]"
        ],
        "expected": "abbabbabb"
      },
      {
        "args": [
          "2[go]3[a]"
        ],
        "expected": "gogoaaa"
      },
      {
        "args": [
          "x2[y1[z]]w"
        ],
        "expected": "xyzyzw"
      },
      {
        "args": [
          "plain"
        ],
        "expected": "plain"
      }
    ]
  },
  {
    "id": "prob_097",
    "title": "Incremental Prefix Word Chain",
    "difficulty": "Hard",
    "category": "Tries/Parsing",
    "fnName": "longestChainWord",
    "prompt": "Given an array of lowercase strings `words`, find the longest word in `words` such that every non-empty prefix of it is also in `words`. Return the lexicographically smallest winner on length ties, or `\"\"` if none exists.",
    "examples": [
      {
        "input": "[[\"k\",\"ka\",\"kav\",\"kavi\",\"a\",\"ab\",\"abc\"]]",
        "output": "\"kavi\""
      }
    ],
    "starterPy": "def longestChainWord(words):\n    # Return result\n    pass\n",
    "starterJs": "function longestChainWord(words) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            "k",
            "ka",
            "kav",
            "kavi",
            "a",
            "ab",
            "abc"
          ]
        ],
        "expected": "kavi"
      },
      {
        "args": [
          [
            "a",
            "banana",
            "app",
            "appl",
            "ap",
            "apply",
            "apple"
          ]
        ],
        "expected": "apple"
      },
      {
        "args": [
          [
            "ab",
            "abc"
          ]
        ],
        "expected": ""
      },
      {
        "args": [
          [
            "b",
            "ba",
            "c",
            "ca"
          ]
        ],
        "expected": "ba"
      }
    ]
  },
  {
    "id": "prob_098",
    "title": "Maximum Non-Overlapping Workshops",
    "difficulty": "Hard",
    "category": "Interval Scheduling",
    "fnName": "maxNonOverlappingEvents",
    "prompt": "Given an array of `[start, end]` intervals `events` (intervals sharing only an endpoint like `[1, 3]` and `[3, 5]` do not overlap), return the maximum number of non-overlapping intervals that can be scheduled.",
    "examples": [
      {
        "input": "[[[1,3],[2,4],[3,5],[0,6]]]",
        "output": "2"
      }
    ],
    "starterPy": "def maxNonOverlappingEvents(events):\n    # Return result\n    pass\n",
    "starterJs": "function maxNonOverlappingEvents(events) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            [
              1,
              3
            ],
            [
              2,
              4
            ],
            [
              3,
              5
            ],
            [
              0,
              6
            ]
          ]
        ],
        "expected": 2
      },
      {
        "args": [
          [
            [
              1,
              2
            ],
            [
              2,
              3
            ],
            [
              3,
              4
            ]
          ]
        ],
        "expected": 3
      },
      {
        "args": [
          [
            [
              1,
              10
            ],
            [
              2,
              3
            ],
            [
              4,
              5
            ],
            [
              6,
              7
            ]
          ]
        ],
        "expected": 3
      },
      {
        "args": [
          []
        ],
        "expected": 0
      }
    ]
  },
  {
    "id": "prob_099",
    "title": "Weighted Freelance Gig Scheduler",
    "difficulty": "Hard",
    "category": "Interval Scheduling",
    "fnName": "maxWeightedSchedule",
    "prompt": "Given an array of `[start, end, pay]` jobs where jobs with `end1 <= start2` do not conflict, return the maximum total pay achievable by selecting a non-overlapping subset of jobs.",
    "examples": [
      {
        "input": "[[[1,3,50],[2,4,10],[3,5,40],[3,6,70]]]",
        "output": "120"
      }
    ],
    "starterPy": "def maxWeightedSchedule(jobs):\n    # Return result\n    pass\n",
    "starterJs": "function maxWeightedSchedule(jobs) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            [
              1,
              3,
              50
            ],
            [
              2,
              4,
              10
            ],
            [
              3,
              5,
              40
            ],
            [
              3,
              6,
              70
            ]
          ]
        ],
        "expected": 120
      },
      {
        "args": [
          [
            [
              1,
              2,
              20
            ],
            [
              2,
              5,
              20
            ],
            [
              3,
              10,
              100
            ],
            [
              6,
              9,
              70
            ]
          ]
        ],
        "expected": 120
      },
      {
        "args": [
          []
        ],
        "expected": 0
      },
      {
        "args": [
          [
            [
              0,
              4,
              30
            ],
            [
              1,
              3,
              50
            ],
            [
              3,
              5,
              40
            ]
          ]
        ],
        "expected": 90
      }
    ]
  },
  {
    "id": "prob_100",
    "title": "Minimum Corridor Camera Cover",
    "difficulty": "Hard",
    "category": "Interval Scheduling",
    "fnName": "minIntervalCover",
    "prompt": "Given a target span `[0, targetLen]` (`targetLen >= 0`) and an array of `[start, end]` sensor intervals `sensors`, return the minimum number of sensors needed to cover the entire `[0, targetLen]` span, or `-1` if full coverage is impossible.",
    "examples": [
      {
        "input": "[10,[[0,2],[4,6],[8,10],[1,9],[1,5],[5,9]]]",
        "output": "3"
      }
    ],
    "starterPy": "def minIntervalCover(targetLen, sensors):\n    # Return result\n    pass\n",
    "starterJs": "function minIntervalCover(targetLen, sensors) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          10,
          [
            [
              0,
              2
            ],
            [
              4,
              6
            ],
            [
              8,
              10
            ],
            [
              1,
              9
            ],
            [
              1,
              5
            ],
            [
              5,
              9
            ]
          ]
        ],
        "expected": 3
      },
      {
        "args": [
          5,
          [
            [
              0,
              1
            ],
            [
              3,
              5
            ]
          ]
        ],
        "expected": -1
      },
      {
        "args": [
          10,
          [
            [
              0,
              10
            ],
            [
              0,
              4
            ],
            [
              4,
              10
            ]
          ]
        ],
        "expected": 1
      },
      {
        "args": [
          0,
          []
        ],
        "expected": 0
      }
    ]
  },
  {
    "id": "prob_101",
    "title": "Dual Hall Schedule Overlap",
    "difficulty": "Hard",
    "category": "Interval Scheduling",
    "fnName": "intersectSchedules",
    "prompt": "Given two sorted arrays of pairwise-disjoint closed intervals `schedA` and `schedB`, return a sorted array of `[start, end]` intervals representing their intersections (including single-point overlaps `[t, t]`).",
    "examples": [
      {
        "input": "[[[0,2],[5,10],[13,23],[24,25]],[[1,5],[8,12],[15,24],[25,26]]]",
        "output": "[[1,2],[5,5],[8,10],[15,23],[24,24],[25,25]]"
      }
    ],
    "starterPy": "def intersectSchedules(schedA, schedB):\n    # Return result\n    pass\n",
    "starterJs": "function intersectSchedules(schedA, schedB) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            [
              0,
              2
            ],
            [
              5,
              10
            ],
            [
              13,
              23
            ],
            [
              24,
              25
            ]
          ],
          [
            [
              1,
              5
            ],
            [
              8,
              12
            ],
            [
              15,
              24
            ],
            [
              25,
              26
            ]
          ]
        ],
        "expected": [
          [
            1,
            2
          ],
          [
            5,
            5
          ],
          [
            8,
            10
          ],
          [
            15,
            23
          ],
          [
            24,
            24
          ],
          [
            25,
            25
          ]
        ]
      },
      {
        "args": [
          [
            [
              1,
              3
            ],
            [
              5,
              9
            ]
          ],
          []
        ],
        "expected": []
      },
      {
        "args": [
          [
            [
              2,
              6
            ]
          ],
          [
            [
              1,
              4
            ],
            [
              5,
              8
            ]
          ]
        ],
        "expected": [
          [
            2,
            4
          ],
          [
            5,
            6
          ]
        ]
      },
      {
        "args": [
          [
            [
              1,
              5
            ]
          ],
          [
            [
              6,
              10
            ]
          ]
        ],
        "expected": []
      }
    ]
  },
  {
    "id": "prob_102",
    "title": "KMP Pattern Match Indices",
    "difficulty": "Hard",
    "category": "Advanced String/Array Algorithms",
    "fnName": "kmpAllMatches",
    "prompt": "Given strings `text` and non-empty `pattern`, use linear-time prefix-function matching (KMP) to return a sorted array of all 0-based starting indices where `pattern` appears in `text` (including overlapping matches).",
    "examples": [
      {
        "input": "[\"ababcababa\",\"aba\"]",
        "output": "[0,5,7]"
      }
    ],
    "starterPy": "def kmpAllMatches(text, pattern):\n    # Return result\n    pass\n",
    "starterJs": "function kmpAllMatches(text, pattern) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          "ababcababa",
          "aba"
        ],
        "expected": [
          0,
          5,
          7
        ]
      },
      {
        "args": [
          "aaaaa",
          "aa"
        ],
        "expected": [
          0,
          1,
          2,
          3
        ]
      },
      {
        "args": [
          "satara",
          "pune"
        ],
        "expected": []
      },
      {
        "args": [
          "xyz",
          "xyz"
        ],
        "expected": [
          0
        ]
      }
    ]
  },
  {
    "id": "prob_103",
    "title": "Palindrome Prefix Padding",
    "difficulty": "Hard",
    "category": "Advanced String/Array Algorithms",
    "fnName": "minFrontCharsForPalindrome",
    "prompt": "Given a string `s`, return the minimum number of characters that must be prepended to the front of `s` to turn the resulting string into a palindrome.",
    "examples": [
      {
        "input": "[\"aacecaaa\"]",
        "output": "1"
      }
    ],
    "starterPy": "def minFrontCharsForPalindrome(s):\n    # Return result\n    pass\n",
    "starterJs": "function minFrontCharsForPalindrome(s) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          "aacecaaa"
        ],
        "expected": 1
      },
      {
        "args": [
          "abcd"
        ],
        "expected": 3
      },
      {
        "args": [
          "madam"
        ],
        "expected": 0
      },
      {
        "args": [
          ""
        ],
        "expected": 0
      }
    ]
  },
  {
    "id": "prob_104",
    "title": "Shortest Log Coverage Window",
    "difficulty": "Hard",
    "category": "Advanced String/Array Algorithms",
    "fnName": "shortestCoverWindow",
    "prompt": "Given strings `log` and non-empty `required`, return the shortest contiguous substring of `log` containing every character of `required` (with multiplicity). Return the leftmost tie or `\"\"` if impossible.",
    "examples": [
      {
        "input": "[\"ADOBECODEBANC\",\"ABC\"]",
        "output": "\"BANC\""
      }
    ],
    "starterPy": "def shortestCoverWindow(log, required):\n    # Return result\n    pass\n",
    "starterJs": "function shortestCoverWindow(log, required) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          "ADOBECODEBANC",
          "ABC"
        ],
        "expected": "BANC"
      },
      {
        "args": [
          "a",
          "aa"
        ],
        "expected": ""
      },
      {
        "args": [
          "abbcab",
          "abc"
        ],
        "expected": "bca"
      },
      {
        "args": [
          "xyz",
          "z"
        ],
        "expected": "z"
      }
    ]
  },
  {
    "id": "prob_105",
    "title": "Target Sum Subarray Counter",
    "difficulty": "Hard",
    "category": "Advanced String/Array Algorithms",
    "fnName": "countTargetSubarrays",
    "prompt": "Given an integer array `nums` (which may include negative values and zeros) and an integer `k`, return the total number of contiguous subarrays whose elements sum to `k`.",
    "examples": [
      {
        "input": "[[1,1,1],2]",
        "output": "2"
      }
    ],
    "starterPy": "def countTargetSubarrays(nums, k):\n    # Return result\n    pass\n",
    "starterJs": "function countTargetSubarrays(nums, k) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            1,
            1,
            1
          ],
          2
        ],
        "expected": 2
      },
      {
        "args": [
          [
            1,
            2,
            3,
            -2,
            2
          ],
          3
        ],
        "expected": 4
      },
      {
        "args": [
          [
            0,
            0,
            0
          ],
          0
        ],
        "expected": 6
      },
      {
        "args": [
          [
            -1,
            -1,
            1
          ],
          0
        ],
        "expected": 1
      }
    ]
  },
  {
    "id": "prob_106",
    "title": "Circular Next Higher Temperature",
    "difficulty": "Hard",
    "category": "Advanced String/Array Algorithms",
    "fnName": "nextCircularPeak",
    "prompt": "Given a circular integer array `readings`, for each index `i` find the first strictly greater temperature moving forward circularly (wrapping around at most once). Return an array of those values, using `-1` if no strictly greater temperature exists.",
    "examples": [
      {
        "input": "[[1,2,1]]",
        "output": "[2,-1,2]"
      }
    ],
    "starterPy": "def nextCircularPeak(readings):\n    # Return result\n    pass\n",
    "starterJs": "function nextCircularPeak(readings) {\n  // Return result\n}\n",
    "tests": [
      {
        "args": [
          [
            1,
            2,
            1
          ]
        ],
        "expected": [
          2,
          -1,
          2
        ]
      },
      {
        "args": [
          [
            31,
            29,
            34,
            30,
            35
          ]
        ],
        "expected": [
          34,
          34,
          35,
          35,
          -1
        ]
      },
      {
        "args": [
          [
            5,
            5,
            5
          ]
        ],
        "expected": [
          -1,
          -1,
          -1
        ]
      },
      {
        "args": [
          []
        ],
        "expected": []
      }
    ]
  }
];
