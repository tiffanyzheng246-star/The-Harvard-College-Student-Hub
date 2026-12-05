// Claude generated a blank skeleton for me with TODOs 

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
    if (earned < 0 || possible <= 0 || earned > possible)
    {
        return null;
    }

    return (earned / possible) * 100;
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
        // Ignore categories without grades or valid weights.
        if (
            category.average === null ||
            !Number.isFinite(category.weight) ||
            category.weight <= 0
        )
        {
            return;
        }

        weightTotal += category.average * category.weight / 100;
        weightGraded += category.weight;
    });

    // Nothing has been graded yet.
    if (weightGraded === 0)
    {
        return {
            percent: null,
            weightGraded: 0
        };
    }

    const currentGrade = weightTotal / (weightGraded / 100);

    return {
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
    const grade = GRADE_SCALE.find(item => percent >= item.minPercent);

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
        return null;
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

    return(previousPoints + newPoints) / (priorCredits + termCredits);

}

function neededTermGPA(priorGPA, priorCredits, termCredits, targetGPA) {
    if (priorCredits < 0 || termCredits <= 0) {
        return null;
    }

    const needed = (
        targetGPA * (priorCredits + termCredits)
        - priorGPA * priorCredits
    ) / termCredits;

    return {
        needed: needed,
        impossible: needed > 4.0
    };
}

// Calculate What-if score or target score
function neededScore(categories, targetPercent) 
{
    let weightedTotal = 0;
    let weightGraded = 0;

    categories.forEach(category =>
    {
        if (
            category.average === null ||
            !Number.isFinite(category.weight) ||
            category.weight <= 0
        )
        {
            return;
        }

        weightedTotal += category.average * category.weight / 100;
        weightGraded += category.weight;
    });

    const remainingWeight = 100 - weightGraded;

    // All course weight has already been graded.
    if (remainingWeight <= 0)
    {
        return {
            needed: null,
            status: "complete"
        };
    }

    const needed =
        (targetPercent - weightedTotal) / (remainingWeight / 100);

    if (needed <= 0)
    {
        return {
            needed: 0,
            status: "secured"
        };
    }

    if (needed > 100)
    {
        return {
            needed: needed,
            status: "impossible"
        };
    }

    return {
        needed: needed,
        status: "possible"
    };
}

// GRADE CAP.
function maxAGrades(classSize) 
{
    if (!Number.isInteger(classSize) || classSize < 1) 
        {
            return null;
        }

    return Math.min
    (
        classSize,
        Math.floor(0.20 * classSize + 4)
    );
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
    const creditsInput = courseCard.querySelector(".course-credits").value;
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
     parent.appendChild(newElement);
     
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

function showCourseResults(courseCard, results) 
{
    // Find the result areas inside this course card.
    const percentOutput = courseCard.querySelector(".course-percent");
    const weightOutput = courseCard.querySelector(".course-weight-graded");
    const letterOutput = courseCard.querySelector(".course-letter");
    const pointsOutput = courseCard.querySelector(".course-gpa-points");

    // Display the average for each category.
    const categoryBlocks = courseCard.querySelectorAll(".category-block");

    categoryBlocks.forEach(categoryBlock => {

        // Read the category's assignments and calculate its average.
        const category = readCategory(categoryBlock);

        const averageOutput = categoryBlock.querySelector(".category-average");

        if (category.average === null) 
        {
            averageOutput.textContent = "Category average: Not graded yet";
        } 
        else 
        {
            averageOutput.textContent =
                "Category average: " + category.average.toFixed(2) + "%";
        }
    });

    // If no categories have grades, display a helpful message.
    if (results.percent === null) 
    {
        percentOutput.textContent = "Current grade: No grades entered";
        weightOutput.textContent = "Graded course weight: 0%";
        letterOutput.textContent = "Letter grade: Not available";
        pointsOutput.textContent = "GPA points: Not available";
        return;
    }

    // Convert the percentage into a letter grade and GPA points.
    const grade = percentToGrade(results.percent);

    // Display the course percentage.
    percentOutput.textContent =
        "Current grade: " + results.percent.toFixed(2) + "%";

    // Display how much of the course has been graded.
    weightOutput.textContent =
        "Graded course weight: " + results.weightGraded.toFixed(2) + "%";

    // Display the letter grade.
    letterOutput.textContent =
        "Letter grade: " + grade.letter;

    // Display GPA points.
    pointsOutput.textContent =
        "GPA points: " + grade.points.toFixed(2);
}

// ChatGPT helped me walk through the logic behind this section
// Rebuilds #cumulative-course-summary from every course card
// (name, percent, letter, points, credits).
function refreshCumulativeSummary() 
{
    // Find the area where the course summary will appear.
    const summary = document.getElementById("cumulative-course-summary");

    // Clear the previous summary before rebuilding it.
    summary.textContent = "";

    // Find every course card on the page.
    const courseCards = document.querySelectorAll(".course-card");

    let completedCount = 0;

    courseCards.forEach(courseCard => 
        {

            // Read the information entered for this course.
            const course = readCourse(courseCard);

            // Ignore courses that have not been marked completed.
            if (!course.completed) 
                {
                    return;
                }

            completedCount++;

            // Calculate the course grade.
            const results = courseGrade(course.categories);

            // Create a paragraph for this course.
            const courseLine = document.createElement("p");

            // Check whether the course has a grade and valid credits.
            if (
            results.percent === null ||
            !Number.isFinite(course.credits) ||
            course.credits <= 0) 
            {
                courseLine.textContent =
                course.name + ": Not included (missing grade or credits)";
            } 
        else 
            {

                // Convert the percentage into a letter grade and GPA points.
                const grade = percentToGrade(results.percent);

                courseLine.textContent =
                    course.name +
                    " | " + results.percent.toFixed(2) + "%" +
                    " | " + grade.letter +
                    " | " + grade.points.toFixed(2) + " GPA points" +
                    " | " + course.credits + " credits";
            }

            // Add the course information to the page.
            summary.appendChild(courseLine);
        });

    // Display a message if no courses are marked completed.
    if (completedCount === 0) 
    {
        summary.textContent = "No completed courses yet.";
    }
}

// Fills .whatif-result in one course card.
function showCourseWhatIf(courseCard, result) 
{
    const output = courseCard.querySelector(".whatif-result");

    if (result.status === "complete")
    {
        output.textContent =
            "All course weight has already been graded.";
    }
    else if (result.status === "secured")
    {
        output.textContent =
            "You have already secured your target grade!";
    }
    else if (result.status === "impossible")
    {
        output.textContent =
            "You would need " + result.needed.toFixed(2) +
            "% across the remaining coursework. This target is not possible.";
    }
    else
    {
        output.textContent =
            "You need an average of " + result.needed.toFixed(2) +
            "% across the remaining coursework.";
    }
}

// Fills #term-gpa-result and #cumulative-gpa-result.
function showCumulativeResults(termGPA, cumulative) 
{
    const termOutput = document.getElementById("term-gpa-result");
    const cumulativeOutput =
        document.getElementById("cumulative-gpa-result");

    if (termGPA === null)
    {
        termOutput.textContent =
            "Term GPA: No completed courses with valid grades and credits.";
    }
    else
    {
        termOutput.textContent =
            "Term GPA: " + termGPA.toFixed(2);
    }

    if (cumulative === null)
    {
        cumulativeOutput.textContent =
            "Cumulative GPA: Not available yet.";
    }
    else
    {
        cumulativeOutput.textContent =
            "Updated cumulative GPA: " + cumulative.toFixed(2);
    }
}

// Fills #cumulative-whatif-result.
function showCumulativeWhatIf(result) 
{
    const output =
        document.getElementById("cumulative-whatif-result");

    if (result.needed < 0)
    {
        output.textContent =
            "You have already reached your target cumulative GPA.";
    }
    else if (result.impossible)
    {
        output.textContent =
            "You would need a term GPA of " +
            result.needed.toFixed(2) +
            ". This is above the maximum of 4.00.";
    }
    else
    {
        output.textContent =
            "You need a term GPA of " +
            result.needed.toFixed(2) +
            " to reach your target cumulative GPA.";
    }
}


// ---------- 6. BUTTON ACTIONS ----------

function handleCurrentTermGPA() {
    const courseCards = document.querySelectorAll(".course-card");
    const coursesForGPA = [];

    courseCards.forEach(courseCard => {
        const course = readCourse(courseCard);
        const results = courseGrade(course.categories);

        // Skip courses without grades or valid credits.
        if (
            results.percent === null ||
            !Number.isFinite(course.credits) ||
            course.credits <= 0
        ) {
            return;
        }

        const grade = percentToGrade(results.percent);

        if (grade === null) return;

        coursesForGPA.push({
            points: grade.points,
            credits: course.credits
        });
    });

    const result = document.getElementById("term-gpa-result");
    const termGPA = weightedGPA(coursesForGPA);

    if (termGPA === null) {
        result.textContent =
            "Enter course grades and credits to calculate your term GPA.";
        return;
    }

    result.textContent =
        "Your current term GPA is " + termGPA.toFixed(2) +
        " (based on " + coursesForGPA.length + " courses).";
}

function handleCalculateCourse(courseCard) 
{
    // Read the information entered in this course card
    const course = readCourse(courseCard);
    // Calculate the current course grade
    const results = courseGrade(course.categories);
    // Display the results on the page
    showCourseResults(courseCard, results);

    refreshCumulativeSummary();
}

function handleCourseWhatIf(courseCard) 
{
    const course = readCourse(courseCard);

    const targetInput =
        courseCard.querySelector(".target-percent").value;

    const targetPercent =
        targetInput.trim() === "" ? null : parseFloat(targetInput);

    const output = courseCard.querySelector(".whatif-result");

    if (
        targetPercent === null ||
        !Number.isFinite(targetPercent) ||
        targetPercent < 0 ||
        targetPercent > 100
    )
    {
        output.textContent =
            "Please enter a target percentage between 0 and 100.";
        return;
    }

    const result = neededScore(course.categories, targetPercent);

    showCourseWhatIf(courseCard, result);
}

function handleCalculateCumulative() 
{
    const priorGPAInput =
        document.getElementById("prior-gpa").value;

    const priorCreditsInput =
        document.getElementById("prior-credits").value;

    const priorCredits =
        priorCreditsInput.trim() === ""
            ? 0
            : parseFloat(priorCreditsInput);

    const priorGPA =
        priorGPAInput.trim() === ""
            ? 0
            : parseFloat(priorGPAInput);

    if (
        !Number.isFinite(priorCredits) ||
        priorCredits < 0
    )
    {
        document.getElementById("cumulative-gpa-result").textContent =
            "Please enter valid prior credits.";
        return;
    }

    if (
        !Number.isFinite(priorGPA) ||
        priorGPA < 0 ||
        priorGPA > 4 ||
        (priorCredits > 0 && priorGPAInput.trim() === "")
    )
    {
        document.getElementById("cumulative-gpa-result").textContent =
            "Please enter a valid prior GPA between 0 and 4.";
        return;
    }

    const courseCards = document.querySelectorAll(".course-card");

    const coursesForGPA = [];

    courseCards.forEach(courseCard =>
    {
        const course = readCourse(courseCard);

        // Only completed courses count toward this term's GPA.
        if (!course.completed)
        {
            return;
        }

        const results = courseGrade(course.categories);

        if (
            results.percent === null ||
            !Number.isFinite(course.credits) ||
            course.credits <= 0
        )
        {
            return;
        }

        const grade = percentToGrade(results.percent);

        coursesForGPA.push({
            points: grade.points,
            credits: course.credits
        });
    });

    // Calculate the term GPA.
    const termGPA = weightedGPA(coursesForGPA);

    // Calculate the total credits completed this term.
    const termCredits = coursesForGPA.reduce(
        (total, course) => total + course.credits,
        0
    );

    // Combine prior GPA and this term's GPA.
    const cumulative = cumulativeGPA(
        priorGPA,
        priorCredits,
        termGPA,
        termCredits
    );

    refreshCumulativeSummary();

    showCumulativeResults(termGPA, cumulative);
}

function handleCumulativeWhatIf() 
{
    const priorGPAInput =
        document.getElementById("prior-gpa").value;

    const priorCreditsInput =
        document.getElementById("prior-credits").value;

    const targetInput =
        document.getElementById("target-cumulative-gpa").value;

    const priorCredits =
        priorCreditsInput.trim() === ""
            ? 0
            : parseFloat(priorCreditsInput);

    const priorGPA =
        priorGPAInput.trim() === ""
            ? 0
            : parseFloat(priorGPAInput);

    const targetGPA =
        targetInput.trim() === ""
            ? null
            : parseFloat(targetInput);

    const output =
        document.getElementById("cumulative-whatif-result");

    if (
        !Number.isFinite(priorCredits) ||
        priorCredits < 0
    )
    {
        output.textContent = "Please enter valid prior credits.";
        return;
    }

    if (
        !Number.isFinite(priorGPA) ||
        priorGPA < 0 ||
        priorGPA > 4 ||
        (priorCredits > 0 && priorGPAInput.trim() === "")
    )
    {
        output.textContent = "Please enter a valid prior GPA between 0 and 4.";
        return;
    }

    if (
        targetGPA === null ||
        !Number.isFinite(targetGPA) ||
        targetGPA < 0 ||
        targetGPA > 4
    )
    {
        output.textContent =
            "Please enter a target GPA between 0 and 4.";
        return;
    }

    // Count all valid course credits entered for this term.
    const courseCards = document.querySelectorAll(".course-card");

    let termCredits = 0;

    courseCards.forEach(courseCard =>
    {
        const course = readCourse(courseCard);

        if (
            Number.isFinite(course.credits) &&
            course.credits > 0
        )
        {
            termCredits += course.credits;
        }
    });

    if (termCredits === 0)
    {
        output.textContent =
            "Please enter course credits before calculating your target GPA.";
        return;
    }

    const result = neededTermGPA(
        priorGPA,
        priorCredits,
        termCredits,
        targetGPA
    );

    showCumulativeWhatIf(result);
}


// ---------- 7. EVENT DELEGATION ----------
function handleCourseListClick(event) 
{
    const target = event.target;
    const calculateCourseButton = target.closest(".calculate-course");
    const calculateWhatIfButton = target.closest(".calculate-whatif");

    // Find out which button was clicked.
    const addCategoryButton = target.closest(".add-category");
    const addItemButton = target.closest(".add-item");
    const removeCourseButton = target.closest(".remove-course");
    const removeCategoryButton = target.closest(".remove-category");
    const removeItemButton = target.closest(".remove-item");

    // Calculate the grade for the selected course
    if (calculateCourseButton)
    {
        const courseCard = calculateCourseButton.closest(".course-card");
        handleCalculateCourse(courseCard);
        return;
    }

    // Calculate the what-if grade for this course.
    if (calculateWhatIfButton)
    {
        const courseCard =
            calculateWhatIfButton.closest(".course-card");

        handleCourseWhatIf(courseCard);
        return;
    }

    // Add a category to the correct course.
    if (addCategoryButton) 
        {
        const courseCard = addCategoryButton.closest(".course-card");
        addCategory(courseCard);
        return;
        }

    // Add an assignment to the correct category
    if (addItemButton) 
    {
        const categoryBlock = addItemButton.closest(".category-block");
        addItem(categoryBlock);
        return;
    }

    // Remove a course
    if (removeCourseButton)
    {
        removeCourseButton.closest(".course-card").remove();
        refreshCumulativeSummary();
        return;
    }

    // Remove a category
    if (removeCategoryButton)
    {
        removeCategoryButton.closest(".category-block").remove();
        refreshCumulativeSummary();
        return;
    }

    // Remove an assignment
    if (removeItemButton)
    {
        removeItemButton.closest(".item-row").remove();
        refreshCumulativeSummary();
        return;

    }
}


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

function handleGradeCap() 
{
    const classSize = Number(
        document.querySelector("#class-size").value
    );

    const result = document.querySelector("#grade-cap-result");

    if (
        document.querySelector("#class-size").value.trim() === "" ||
        !Number.isInteger(classSize) ||
        classSize < 1
    ) {
        result.textContent = "Please enter a valid class size.";
        return;
    }

    const maxA = maxAGrades(classSize);

    result.textContent =
        `For a class of ${classSize} students, the maximum number of A grades is ${maxA}.`;
}

// ---------- 8. STARTUP ----------
function init() 
{
    document.querySelector("#calculate-grade-cap")
    .addEventListener("click", handleGradeCap);

    const currentTermButton =
    document.getElementById("calculate-current-term-gpa");

    if (currentTermButton) {
    currentTermButton.addEventListener("click", handleCurrentTermGPA);
    }

    const courseList = document.getElementById("course-list");

    const addCourseButton =
        document.getElementById("add-course");

    const calculateCumulativeButton =
        document.getElementById("calculate-cumulative-gpa");

    const calculateNeededButton =
        document.getElementById("calculate-needed-gpa");

    // Update assignment percentages while typing.
    courseList.addEventListener("input", handleItemInput);

    // Update the cumulative summary when a course is checked or unchecked.
    courseList.addEventListener("change", event =>
    {
        if (event.target.classList.contains("course-completed"))
        {
            refreshCumulativeSummary();
        }
    });

    // Add a course.
    addCourseButton.addEventListener("click", addCourse);

    // Handle buttons inside course cards.
    courseList.addEventListener("click", handleCourseListClick);

    // Calculate term and cumulative GPA.
    calculateCumulativeButton.addEventListener(
        "click",
        handleCalculateCumulative
    );

    // Calculate the term GPA needed for a target cumulative GPA.
    calculateNeededButton.addEventListener(
        "click",
        handleCumulativeWhatIf
    );

    // Display one course card when the calculator opens.
    addCourse();
}

init();