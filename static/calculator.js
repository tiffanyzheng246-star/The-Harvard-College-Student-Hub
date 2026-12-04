// ---------- 1. CONSTANTS (change numbers here, nowhere else) ----------

const GRADE_SCALE = [
    { minPercent: 93, letter: "A", points: 4.0 },
    { minPercent: 90, letter: "A-", points: 3.7 },
    { minPercent: 87, letter: "B+", points: 3.3 },
    { minPercent: 83, letter: "B", points: 3.0 },
    { minPercent: 80, letter: "B-", points: 2.7 },
    { minPercent: 77, letter: "C+", points: 2.3 },
    { minPercent: 73, letter: "C", points: 2.0 },
    { minPercent: 70, letter: "C-", points: 1.7 },
    { minPercent: 67, letter: "D+", points: 1.3 },
    { minPercent: 63, letter: "D", points: 1.0 },
    { minPercent: 60, letter: "D-", points: 0.7 },
    { minPercent: 0, letter: "F", points: 0.0 }
];

// TODO: grade cap numbers from the official Harvard policy you
// confirmed (percentage, any fixed extra count, rounding rule).
const GRADE_CAP = {
    // TODO
};


// ---------- 2. PURE MATH (never touches the page) ----------
// Convert one assignment into a percentage
function itemToPercent(earned, possible) 
// makes sure both values are valid
{
    if (earned === null || possible === null)
    {
        return null;
    }
    if (!Number.isFinite(earned) || !Number.isFinite(possible))
    {
        return null;
    }
    if (earned > 0 || possible <= 0 || earned > possible)
    {
        return null;
    }
}

// Calculate the simple average of assignment percentages
function categoryAverage(itemPercents) 
{
    // Remove assignments that have not been graded
    const gradedItems = itemPercents.filter(percent => percent !== null);

    // No graded assignments means no average yet
    if (gradedItems.length === 0)
    {
        return null;
    }
    // Add all percentages together
    const total = gradedItems.reduce((sum, percent) => sum + percent, 0);

    // Divide by the number of graded assignments
    return total / gradedItems.length;
}

// Calculate a course grade using completed categories only
function courseGrade(categories) 
{
    let weightTotal = 0;
    let weightGraded = 0;

    categories.forEach(category =>
    {
        // Ignore categories that have no grades yet
        if (category.average === null)
        {
            return;
        }
        weightTotal += category.average * category.weight / 100;
        weightGraded += category.weight;
    }
    );
    // Nothing has been graded yet
    if (weightGraded === 0)
    {
        return{
            percent: null,
            weightGraded: 0
        };
    }

    // Divide by the weight that has actually been graded
    const currentGrade = weightedTotal / (weightGraded / 100);

    return{
        percent: currentGrade,
        weightGraded: weightGraded
    };
}

// Convert a course percentage into a letter grade and GPA points
function percentToGrade(percent) 
{
    if (percent === null || !Number.isFinite(percent))
    {
        return null;
    }
    // Find the first matching grade in our scale
    const grade = GRADE_SCALE.find(item => percent => item.minPercent);

    return grade || null;
}

// Calculate GPA weighted by course credits
function weightedGPA(courses) 
{
    let totalPoints = 0;
    let totalCredits = 0;

    courses.forEach(course =>
    {
        if (course.points === null || course.credits <= 0)
        {
            return;
        }
        totalPoints += course.points * course.credits;
        totalCredits += course.credits;
    }
    );

    if (totalCredits === 0)
    {
        return nulll
    }
    return totalPoints / totalCredits;
}

// Calculate student's updated cumulative GPA
function cumulativeGPA(priorGPA, priorCredits, termGPA, termCredits) 
{
    if (priorCredits < 0 || termCredits < 0)
    {
        return null;
    }

    // if student has no prior credits their cumulative GPA is their term GPA
    if (priorCredits === 0)
    {
        return termGPA;
    }

    // if no new credits were completed, keep previous GPA
    if (termCredits === 0)
    {
        return priorGPA;
    }

    const previousPoints = priorGPA * priorCredits;
    const newPoints = termGPA * termCredits;

    return(previousPoints + newPoints) / (prior Credits + termCredits);

}

// Calculate What-if score or target score
function neededScore(categories, targetPercent) 
{
    let weightedTotal = 0;
    let weightGraded = 0;

    categories.forEach(category =>
    {
        if (category.average === null)
        {
            return;
        }
        weightedTotal += category.average * category.weight / 100;
        weightGraded += category.weight;
    }
    );
    
    const remainingWeight = 100 - weightGraded;

    // The student has no remaining course work
    if (remainingWeight <= 0)
    {
        return{
            needed: null,
            status: "complete"
        };
    }
    
    const needed = (targetPercent - weightedTotal) / (remainingWeight / 100);
    if (needed <= 0)
    {
        return{
            needed: needed,
            status: "secured"
        };
    }
    if (needed > 100)
    {
        return{
            needed: needed,
            status: "impossible"
        };
    }
    return{
        needed: needed,
        status: "possible"
    }
}

// WHAT-IF (cumulative).
// Calculate the term GPA needed to reach cumulative GPA targe
function neededTermGPA(priorGPA, priorCredits, termCredits, targetGPA) 
{
    if (priorCredits < 0 || termCredits <= 0)
    {
        return null;
    }
    if (priorCredits === 0)
    {
        return{
            needed: target.GPA,
            impossible: targetGPA > 4.0
        };
    }
    const needed = (
        targetGPA * (priorCredits + termCredits)
        - priorGPA * priorCredits) / termCredits;
    
    return{
        needed: needed,
        impossible: needed > 4.0
    };
    
}

// GRADE CAP.
// Input: classSize. Output: max number of A-range grades,
// using GRADE_CAP. Test small, medium, and large classes.
function maxAGrades(classSize) {
    // TODO
}


// ---------- 3. READING THE PAGE ----------

// Read one assignment
function readItem(itemRow) 
{
    const earnedInput = itemRow.querySelector(".item-earned").value;
    const possibleInput = itemRow.querySelector(".item-possible").value;

    // Blank inputs should be treated as missing
    const earned = earnedInput.trim() === "" ? null : parseFloat(earnedInput);
    const possible = possibleInput.trim() === "" ? null : parseFloat(possibleInput);
    return{
        earned: earned,
        possible: possible
    };
}

// Read one category and all its assignments
function readCategory(categoryBlock) 
{
    const name = categoryBlock.querySelector(".category-name").value;
    const weightInput = categoryBlock.querySelector(".category-weight").value;
    const weight = weightInput.trim() === "" ? null : parseFloat(weightInput);

    // Find every assignment inside this category
    const itemRows = categoryBlock.querySelectorAll(".item-row");
    // Read each assignment
    const items = Array.from(itemRows).map(itemRow =>
    {
        const item = readItem(itemRow);
        return itemToPercent(item.earned, item.possible);
    }
    );

    // Calculate the category average
    const average = categoryAverage(items);
    return{
        name: name,
        weight: weight,
        average: average,
        itemPercents: items
    };
}

// Read one course and its categories
function readCourse(courseCard) 
{
    const name = courseCard.querySelector(".course-name").value;
    const creditsInput = courseCard.querySelector(".course-credts").value;
    const credits = creditsInput.trim() === "" ? null : parseFloat(creditsInput);
    const completed = courseCard.querySelector(".course-completed").checked;

    // Find every category in this course
    const categoryBlocks = courseCard.querySelectorAll(".category-block");

    // Read each category
     const categories = Array.from(categoryBlocks).map(categoryBlock =>
     {
        return readCategory(categoryBlock);
     }
    );
    return{
        name: name,
        credits: credits,
        completed: completed,
        categories: categories
    };
}


// ---------- 4. ADDING AND REMOVING PIECES ----------

function addFromTemplate(templateId, parent) 
{
    const template = document.getElementById(templateId);

    // Make a copy of the template's main element
     const newElement = template.content.firstElementChild.cloneNode(true);

     // Put the new element inside is parent
     container.appendChild(newElement);
     
     return newElement;
}


function addCourse() 
{
    const courseList = document.getElementById("course-list");
    return addFromTemplate("course-template", courseList);
}


function addCategory(courseCard) 
{
    const categoryList = courseCard.querySelector(".category-list");
    return addFromTemplate("category-template", categoryList);
}

function addItem(categoryBlock) 
{
    const itemList = categoryBlock.querySelector(".item-list");
    return addFromTemplate("item-template", itemList);
}


// ---------- 5. SHOWING RESULTS ----------
// These write to the page and contain no math.
// Round with toFixed(2) HERE, not in the math functions.
// Show a friendly message for null results, never "NaN".

// Fills .course-percent, .course-weight-graded, .course-letter
// and each category's .category-average inside one course card.
function showCourseResults(courseCard, results) {
    // TODO
}

// Rebuilds #cumulative-course-summary from every course card
// (name, percent, letter, points, credits).
function refreshCumulativeSummary() {
    // TODO
}

// Fills .whatif-result in one course card.
function showCourseWhatIf(courseCard, result) {
    // TODO
}

// Fills #term-gpa-result and #cumulative-gpa-result.
function showCumulativeResults(termGPA, cumulative) {
    // TODO
}

// Fills #cumulative-whatif-result.
function showCumulativeWhatIf(result) {
    // TODO
}


// ---------- 6. BUTTON ACTIONS ----------
// Each one: read from the page -> call the math -> show results.

// Input: the .course-card the button is inside.
function handleCalculateCourse(courseCard) {
    // TODO: readCourse -> courseGrade -> percentToGrade -> show
    // Then call refreshCumulativeSummary().
}

function handleCourseWhatIf(courseCard) {
    // TODO
}

function handleCalculateCumulative() {
    // TODO: use the course data from the cards plus #prior-gpa
    // and #prior-credits
}

function handleCumulativeWhatIf() {
    // TODO
}


// ---------- 7. EVENT DELEGATION ----------
function handleCourseListClick(event) 
{
    const target = event.target;

    // Find out which button was clicked.
    const addCategoryButton = target.closest(".add-category");
    const addItemButton = target.closest(".add-item");
    const removeCourseButton = target.closest(".remove-course");
    const removeCategoryButton = target.closest(".remove-category");
    const removeItemButton = target.closest(".remove-item");

    // Add a category to the correct course.
    if (addCategoryButton) 
        {
        const courseCard = addCategoryButton.closest(".course-card");
        addCategory(courseCard);
        return;
        }

    // Remove a course
    if (removeCourseButton)
    {
        removeCourseButton.closest(".course-card").remove();
        return;
    }

    // Remove a category
    if (removeCategoryButton)
    {
        removeCategoryButton.closest(".category-block").remove();
        return;
    }

    // Remove an assignment
    if (removeItemButton)
    {
        removeItemButton.closest(".item-row").remove();
    }
}

// Optional: a listener on "input" events to update each item's
// .item-percent live as the user types.
function handleItemInput(event) {

    // Only respond to changes in the two points inputs.
    if (
        !event.target.classList.contains("item-earned") &&
        !event.target.classList.contains("item-possible")
    ) 
    {
        return;
    }

    // Find the assignment row containing the changed input.
    const itemRow = event.target.closest(".item-row");

    // Read the student's points.
    const item = readItem(itemRow);
     // Calculate the percentage.
    const percent = itemToPercent(item.earned, item.possible);

    // Find where the percentage should appear.
    const result = itemRow.querySelector(".item-percent");

    // Display the result.
    if (percent === null) 
        {
        result.textContent = "";
        } 
    else 
        {
        result.textContent = percent.toFixed(2) + "%";
        }
}


// ---------- 8. STARTUP ----------
function init() 
{
    const courseList = document.getElementById("course-list");
    const addCourseButton = document.getElementById("add-course");
    
    courseList.addEventListener("input", handleItemInput);
    // Listen for clicks on the Add Course button.
    addCourseButton.addEventListener("click", addCourse);

    // Listen for clicks on buttons inside course cards.
    courseList.addEventListener("click", handleCourseListClick);

    // Display one course when the calculator first opens.
    addCourse();
}

init();