The Harvard College Student Hub
by: Kelly Ji and Tiffany Zheng

The Harvard College Student Hub is an all-in-one calendar, grade calculator, and virtual college advisor that helps Harvard college students navigate classes and extracurriculars while planning an optimal schedule to balance all of their commitments. Our app helps Harvard students plan both academics and extracurriculars through a grade calculator, calendar tracker, smart schedule generator, and club recommendations. On the academic side, the grade calculator allows students to input specific assignments within a course to calculate the overall grade within the course, a cumulative GPA calculator, and a grade cap feature which allows the student to calculate how many people are able to receive an A within a specific course per the new administrative policy. It also asks students to enter their target grade before informing the user on the grades they may need on remaining assignments or tests to achieve their goals. This will be useful for the student as they begin to make and balance their academic deadlines/studying with extracurriculars, leading them to the other features of the app.

On the extracurricular and calendar planning components of the app, users can first select clubs they are in or interested in, with the app helping to provide recommendations for similar organizations to join. Next, students can add events or deadlines for any groups they are in, including clubs, courses, or other categories they choose to add. They may then choose to assign different priorities to the commitments that they add, with the calendar and to-do list providing a clean display of upcoming tasks or events. Finally, the smart-scheduler helps the Harvard student to optimize their schedule, factoring in eating and sleeping schedules, events, preferred study and break duration, as well as event priority to create a weekly hour-by-hour schedule for students that will allow them to dedicate time for all of their most stressful activities accordingly. With this app, Harvard students can both track their academics and extracurriculars but also get live recommendations, positioning the app as a virtual planner and advisor to help students manage their semester at college!

Video Introduction URL: https://youtu.be/PmJS4OUixX0

Requirements:
1. The project runs in GitHub codespace and requires:
2. Python (Version 3.14.2)
3. Flask (Version 3.1.3)
4. Jinja2 (Version 3.1.6)
5. Modern Web Browser with JavaScript

Setup:
1. Download the project repository from Github here
2. Extract the ZIP file
3. Upload the project repository to coding environment
4. Navigate to project folder
5. Run cd flask
6. Install required dependencies (pip install -r requirements.txt)
7. Launch Application: flask run

Configuration:
No additional configurations are needed to run the app at this time.

Running: 
To run the app from your coding terminal: 
1. Type flask run into your terminal
2. You should expect to see a prompt to “Open in Browser”. Click on it (or open the URL that appears) to access the website. 
   You should be on the Calendar tab when you first open the website. See below for how to use the key features.


Using The Harvard College Student Hub: Key Features

Grade Calculator: 
    Under the GPA Calculator, students can calculate their overall GPA within a class, the overall class grade, their cumulative GPA, and a grade cap calculator. Start by going to the Calculator tab, where you are greeted by three different sections. The first is the course calculator. Here, students can lable their course name then add a category of assignments with the "Add Category" button. Under that specific category, students can input individual assignments for the calculator to automatically generate the score on the specific assignment and the overall grade in the course after clicking calculate grade. After inputing all grades, the student can then calculate their GPA for the term. The second box underneath that is the Cumulative GPA calculator, where students can find out their future cumulative GPA by inputing their past GPA and their current GPA. By sure to click the "course completed" check box to include all current courses within the cumulative GPA. All grade calculators contain a "What-if" score where students can find out what score they need to get in order to reach their target GPA. Finally, the last section of the calculator is the grade cap. With the relatively new policy, the current calculator design for the grade cap is simple; input the number of people enrolled in your class to find out how many people will receive an "A". 

Club Explorer and Recommendations: 
    Begin by navigating to the Calendar tab once you open the app website. Under “My clubs & groups”, search for interested clubs or browse through all 556 organizations that have been listed by scrolling through club names or clicking through different categories. For each club you add, use the drop-down that appears to indicate whether you are applying, currently in, or interested in the club to allow recommendations to be generated for you. Next, under the “Add to calendar” tab, there should be a “Recommended for you” section. If you choose to display the dropdown, you can see tailored recommendations of different clubs for you based on your currently selected clubs. If any clubs are of interest in the recommendations section, click the “add club” button on the bottom right. You may select up to 15 clubs.

Calendar and To-Do List: 
    Under the club recommendations in the “Add to calendar” section of the Calendar tab, you can add both Events and Deadlines by filling in the name of the event, choosing the club or group, date, time, location (events), description, and assigning a priority (high, normal, low). Click the Add Event button to add the event or deadline to both the calendar and to-do list below. You can also edit events after they have been created by using the little pencil feature on the top right of each event or delete events by clicking the “X” button. Once an event/deadline is completed, click the checkbox on the left of the event in the To-do list section to mark it as complete. You can order the to-do list by priority or date and click on specific dates on the calendar to view events/deadlines for that day.
   To add additional groups (i.e. for your courses or personal/family obligations) beyond clubs, go to the “Create your own group” dropdown below the club listings and type in the name of the group. Assign a unique label by choosing the colors below and click Create group once complete. You will be able to add events or deadlines for any groups you create. Finally, click the download calendar pdf to export your monthly calendar to your computer. 

Smart Schedule Generator: 
    To generate an optimal schedule for your events, click the Generate Smart Schedule button below the to-do list on the Calendar tab or navigate directly to the Smart Scheduler tab directly in the app website. First, under the “Customize your week” tab, select a date and fill in your working preferences (earliest/latest working time, how long your study sessions are, and how much time you need for break). Click Generate Smart Schedule to get a weekly Monday-Sunday schedule (beginning on the day you selected) including built in study/work time, events, and breaks. You can also change how long you want to study or take breaks and click the Regenerate smart schedule button to get a new optimized schedule. Finally, download this schedule onto your computer by clicking the “Download Smart Schedule PDF” button.

References & Additional Notes: 
    The list of current Harvard College student organizations and their websites was extracted and copied over from the Harvard SOCO app. Some clubs did not include a website and other club websites may be undergoing maintenance or have been taken down. We did not filter individual club website URLs for this app and simply extracted the club information directly from SOCO.
    The theme and color scheme of the app was inspired by the following template: https://www.etsy.com/listing/1330338084/digital-planner-weekly-planner-aesthetic
