export interface ExplainExample {
  id: string;
  title: string;
  code: string;
  plainEnglish: string;
}

export interface ExplainFaq {
  question: string;
  answer: string;
}

export interface ExplainLanguageConfig {
  slug: string;
  name: string;
  title: string;
  metaDescription: string;
  heroHeadline: string;
  heroSubhead: string;
  examples: ExplainExample[];
  faqs: ExplainFaq[];
}

export const EXPLAIN_LANGUAGES: Record<string, ExplainLanguageConfig> = {
  python: {
    slug: "python",
    name: "Python",
    title: "Python Code to Plain English",
    metaDescription:
      "Paste any Python snippet, loop, or dictionary function and read what it does in calm, plain English — then edit the English to update the code.",
    heroHeadline: "Python code, explained in plain English.",
    heroSubhead:
      "Understand loops, functions, lists, and homework snippets without guessing. Edit the English side and watch your Python code update itself.",
    examples: [
      {
        id: "py-grade-avg",
        title: "Grade Average & Pass Check",
        code: `def average_grade(scores):\n    total = sum(scores)\n    avg = total / len(scores)\n    return "Pass" if avg >= 60 else "Needs review"`,
        plainEnglish: `What this does:\nCalculates the average of a list of test scores and returns whether the student passed.\n\nStep by step:\n1. Add all numbers in the scores list together.\n2. Divide the total by how many scores there are to find the average.\n3. Return "Pass" if the average is 60 or higher, otherwise return "Needs review".`,
      },
      {
        id: "py-word-count",
        title: "Dictionary Word Counter",
        code: `counts = {}\nfor word in sentence.lower().split():\n    counts[word] = counts.get(word, 0) + 1\nprint(counts)`,
        plainEnglish: `What this does:\nCounts how many times each word appears in a sentence.\n\nStep by step:\n1. Start with an empty dictionary called counts.\n2. Lowercase the sentence and split it into individual words.\n3. Add 1 to each word's count (starting from 0 if it hasn't been seen yet) and print the result.`,
      },
    ],
    faqs: [
      {
        question: "Can Anuvaad explain Python homework or AI-generated scripts?",
        answer:
          "Yes. Paste any Python script—from simple loops to multi-function class files—and choose Simple (Age 10+) or Student mode.",
      },
      {
        question: "Can I edit the plain English to change my Python code?",
        answer:
          "Yes. Edit any sentence in the Plain English panel and click Update Code to rewrite the Python snippet while preserving its structure.",
      },
      {
        question: "Is my Python code stored by Anuvaad?",
        answer:
          "Guests have zero account storage; signed-in users can view or delete saved items anytime. Requests are processed by third-party cloud AI providers under their own terms, so never paste passwords, API keys, or secrets.",
      },
    ],
  },
  java: {
    slug: "java",
    name: "Java",
    title: "Java Code to Plain English",
    metaDescription:
      "Translate Java classes, ArrayLists, binary search, and AP CS homework into clear, step-by-step plain English.",
    heroHeadline: "Java classes and loops, in plain English.",
    heroSubhead:
      "Turn verbose Java boilerplate, OOP methods, and AP Computer Science assignments into clear, readable steps.",
    examples: [
      {
        id: "java-binary-search",
        title: "Binary Search in an Array",
        code: `public static int binarySearch(int[] nums, int target) {\n    int left = 0, right = nums.length - 1;\n    while (left <= right) {\n        int mid = left + (right - left) / 2;\n        if (nums[mid] == target) return mid;\n        if (nums[mid] < target) left = mid + 1;\n        else right = mid - 1;\n    }\n    return -1;\n}`,
        plainEnglish: `What this does:\nFinds the position of a target number inside a sorted array by cutting the search range in half each step.\n\nStep by step:\n1. Start with pointers at the beginning (left) and end (right) of the array.\n2. Check the middle element; if it matches target, return its index.\n3. If the middle value is smaller than target, search the right half; otherwise search the left half.\n4. Return -1 if the number is not found.`,
      },
      {
        id: "java-cashier",
        title: "Cashier Change Calculator",
        code: `import java.util.*;\nclass Cashier {\n    public static int countQuarters(int cents) {\n        return cents / 25;\n    }\n}`,
        plainEnglish: `What this does:\nDefines a Cashier helper that calculates how many 25-cent quarters fit into a given number of cents.\n\nStep by step:\n1. Import Java's utility classes.\n2. Create a class named Cashier with a countQuarters method.\n3. Divide cents by 25 using integer division and return the whole number of quarters.`,
      },
    ],
    faqs: [
      {
        question: "Does Anuvaad handle long Java files with multiple classes?",
        answer:
          "Yes. Heavy Java files automatically route to our high-context Gemini model with a larger output budget so explanations stay complete.",
      },
      {
        question: "Why does Java sometimes look complicated to beginners?",
        answer:
          "Java requires explicit types and class wrappers. Anuvaad translates the intent behind every method and loop into everyday English.",
      },
      {
        question: "Can I copy the explanation into my lab notes?",
        answer:
          "Yes. Use Copy Markdown in the Plain English pane to copy both the Java code and numbered steps formatted for Notion, Obsidian, or docs.",
      },
    ],
  },
  c: {
    slug: "c",
    name: "C",
    title: "C Code to Plain English",
    metaDescription:
      "Understand C pointers, arrays, printf/scanf, and memory loops in plain English with Anuvaad.",
    heroHeadline: "C pointers and loops, demystified.",
    heroSubhead:
      "Read what #include, pointers, arrays, and classic C algorithms actually do—without getting lost in syntax.",
    examples: [
      {
        id: "c-swap-pointers",
        title: "Swap Two Numbers with Pointers",
        code: `#include <stdio.h>\nvoid swap(int *a, int *b) {\n    int temp = *a;\n    *a = *b;\n    *b = temp;\n}`,
        plainEnglish: `What this does:\nSwaps the values stored at two memory addresses.\n\nStep by step:\n1. Save the value pointed to by a into a temporary variable temp.\n2. Copy the value pointed to by b into a.\n3. Put the saved temp value into b.`,
      },
      {
        id: "c-max-array",
        title: "Find Maximum in an Array",
        code: `#include <stdio.h>\nint findMax(int arr[], int n) {\n    int max = arr[0];\n    for (int i = 1; i < n; i++) {\n        if (arr[i] > max) max = arr[i];\n    }\n    return max;\n}`,
        plainEnglish: `What this does:\nScans an array of numbers and returns the largest value.\n\nStep by step:\n1. Assume the first element arr[0] is the largest so far.\n2. Loop through the remaining elements; whenever a larger number appears, update max.\n3. Return max after checking every item.`,
      },
    ],
    faqs: [
      {
        question: "Does Anuvaad explain C pointers like *ptr and &x?",
        answer:
          "Yes. Student mode explains dereferencing (*ptr) and address-of (&x) clearly so pointer logic is easy to trace.",
      },
      {
        question: "Will C code be misdetected as Python?",
        answer:
          "No. Anuvaad detects C headers (#include <stdio.h>), printf, scanf, and int main() automatically.",
      },
      {
        question: "Can I test an example trace on my C code?",
        answer:
          "Yes. Open Studio and click Try Example to walk through how values change step by step.",
      },
    ],
  },
  cpp: {
    slug: "cpp",
    name: "C++",
    title: "C++ Code to Plain English",
    metaDescription:
      "Explain C++ STL vectors, recursion, cin/cout, and competitive programming solutions in plain English.",
    heroHeadline: "C++ STL and recursion, made readable.",
    heroSubhead:
      "Break down vectors, references, std::sort, and recursive algorithms into calm, step-by-step English.",
    examples: [
      {
        id: "cpp-vector-sort",
        title: "Sort & Filter a Vector",
        code: `#include <iostream>\n#include <vector>\n#include <algorithm>\nint main() {\n    std::vector<int> nums = {5, 2, 9, 1};\n    std::sort(nums.begin(), nums.end());\n    std::cout << nums.back() << std::endl;\n    return 0;\n}`,
        plainEnglish: `What this does:\nSorts a list of numbers from smallest to largest and prints the biggest one.\n\nStep by step:\n1. Create a vector called nums with four numbers.\n2. Sort the entire vector in ascending order.\n3. Print the last element (the largest number) and exit.`,
      },
      {
        id: "cpp-factorial",
        title: "Recursive Factorial",
        code: `int factorial(int n) {\n    if (n <= 1) return 1;\n    return n * factorial(n - 1);\n}`,
        plainEnglish: `What this does:\nComputes the factorial of n (n!) using recursion.\n\nStep by step:\n1. Stop and return 1 when n is 1 or less.\n2. Otherwise, multiply n by the factorial of n - 1.`,
      },
    ],
    faqs: [
      {
        question: "Does Anuvaad understand C++ STL containers like std::vector and std::map?",
        answer:
          "Yes. Anuvaad recognizes standard C++ headers and explains STL operations like sort, push_back, and iterators in plain English.",
      },
      {
        question: "Is it free for competitive programming and DSA prep?",
        answer:
          "Yes. Anuvaad is completely free with generous daily limits and no subscriptions.",
      },
      {
        question: "Can I switch between C++ and English edits?",
        answer:
          "Yes. Edit the English steps and click Update Code to adjust conditions, bounds, or output formatting.",
      },
    ],
  },
  javascript: {
    slug: "javascript",
    name: "JavaScript",
    title: "JavaScript Code to Plain English",
    metaDescription:
      "Understand JavaScript async/await, array map/filter, DOM events, and React helpers in plain English.",
    heroHeadline: "JavaScript async & array logic, clearly explained.",
    heroSubhead:
      "Make sense of arrow functions, fetch calls, .map()/.filter() chains, and interactive browser code in seconds.",
    examples: [
      {
        id: "js-filter-map",
        title: "Filter & Format Active Users",
        code: `const activeNames = users\n  .filter((u) => u.active)\n  .map((u) => u.name.toUpperCase());\nconsole.log(activeNames);`,
        plainEnglish: `What this does:\nBuilds a list of uppercase names for only the users who are currently active.\n\nStep by step:\n1. Keep only the user objects where active is true.\n2. Convert each remaining user's name to uppercase.\n3. Print the resulting list of names.`,
      },
      {
        id: "js-fetch-json",
        title: "Async Fetch Helper",
        code: `async function loadProfile(id) {\n  const res = await fetch(\`/api/users/\${id}\`);\n  if (!res.ok) throw new Error("Not found");\n  return res.json();\n}`,
        plainEnglish: `What this does:\nFetches a user profile from an API and returns the parsed JSON data.\n\nStep by step:\n1. Request the user's endpoint and wait for the server response.\n2. If the response failed, throw a "Not found" error.\n3. Parse and return the JSON body.`,
      },
    ],
    faqs: [
      {
        question: "Does Anuvaad work with TypeScript as well as JavaScript?",
        answer:
          "Yes. TypeScript type annotations and interfaces are detected automatically and explained clearly.",
      },
      {
        question: "Can I explain code generated by ChatGPT or Claude?",
        answer:
          "Yes. Paste any snippet you received from an AI assistant to verify what every line actually does before running it.",
      },
      {
        question: "Can I share an explanation with a classmate?",
        answer:
          "Yes. Signed-in users can create a read-only share link from the Saved page.",
      },
    ],
  },
  sql: {
    slug: "sql",
    name: "SQL",
    title: "SQL Query to Plain English",
    metaDescription:
      "Translate SQL SELECT, JOIN, GROUP BY, and WHERE queries into clear plain English for database classes and analytics.",
    heroHeadline: "SQL queries, translated to plain English.",
    heroSubhead:
      "Read complex JOINs, GROUP BY aggregations, and subqueries as clear sentences before running them on your database.",
    examples: [
      {
        id: "sql-join-group",
        title: "Top Customers by Order Total",
        code: `SELECT c.name, COUNT(o.id) AS order_count, SUM(o.total) AS spent\nFROM customers c\nJOIN orders o ON o.customer_id = c.id\nGROUP BY c.name\nHAVING SUM(o.total) > 100\nORDER BY spent DESC;`,
        plainEnglish: `What this does:\nFinds customers who have spent more than 100 total and lists them from highest to lowest spend.\n\nStep by step:\n1. Combine each customer with their matching orders.\n2. Group the rows by customer name to count their orders and sum their spending.\n3. Keep only customers who spent over 100 and sort them from highest to lowest.`,
      },
      {
        id: "sql-recent-signups",
        title: "Recent Active Signups",
        code: `SELECT email, created_at\nFROM users\nWHERE is_active = true\nORDER BY created_at DESC\nLIMIT 20;`,
        plainEnglish: `What this does:\nGets the 20 most recently created active user accounts.\n\nStep by step:\n1. Look in the users table and keep only rows where is_active is true.\n2. Sort newest accounts first and return the top 20.`,
      },
    ],
    faqs: [
      {
        question: "Does Anuvaad explain PostgreSQL and MySQL queries?",
        answer:
          "Yes. Standard SQL queries including JOIN, CTEs (WITH), GROUP BY, HAVING, and window functions are explained step by step.",
      },
      {
        question: "Can I edit the English to modify a SQL query?",
        answer:
          "Yes. Change a filter or sort rule in Plain English and click Update Code to regenerate the SQL.",
      },
      {
        question: "Is my database schema safe?",
        answer:
          "Anuvaad does not store guest queries, and no database credentials are ever needed. Because third-party AI providers process requests under their own terms, avoid pasting passwords, API keys, or proprietary secrets.",
      },
    ],
  },
};

export const EXPLAIN_LANGUAGE_LIST = Object.values(EXPLAIN_LANGUAGES);

export function getExplainLanguage(slug: string): ExplainLanguageConfig | undefined {
  return EXPLAIN_LANGUAGES[slug.toLowerCase()];
}

export function findExplainPreset(
  presetId: string,
  langSlug?: string | null
): { language: string; example: ExplainExample } | undefined {
  if (langSlug) {
    const lang = getExplainLanguage(langSlug);
    const match = lang?.examples.find((ex) => ex.id === presetId);
    if (lang && match) return { language: lang.slug, example: match };
  }
  for (const lang of EXPLAIN_LANGUAGE_LIST) {
    const match = lang.examples.find((ex) => ex.id === presetId);
    if (match) return { language: lang.slug, example: match };
  }
  return undefined;
}

export function formatStudyNotesMarkdown(params: {
  language: string;
  code: string;
  plainEnglish: string;
}): string {
  const lang = (params.language || "text").trim().toLowerCase();
  const codeBlock = (params.code || "").trim();
  const explanation = (params.plainEnglish || "").trim();
  return [
    `### Code (${lang})`,
    "",
    `\`\`\`${lang}`,
    codeBlock,
    "```",
    "",
    "### Plain English Explanation",
    "",
    explanation,
  ].join("\n");
}
