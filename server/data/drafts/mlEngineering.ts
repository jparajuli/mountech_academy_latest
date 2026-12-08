// DRAFT teaching material for "Machine Learning Engineering", written from the
// module topics on mountech.com.np. It goes in unpublished: the course instructor
// reads, corrects and publishes it before any learner sees it.
import type { CourseDraft } from "./types";

export const mlEngineering: CourseDraft = {
  courseId: "machine-learning-engineering",
  title: "Machine Learning Engineering",
  modules: [
    {
      title: "ML Foundations & Feature Engineering",
      notes: `## Kinds of learning
- **Supervised:** learn from inputs with known answers, such as predicting a price or a class.
- **Unsupervised:** find structure without answers, such as grouping similar households.
- **Semi-supervised:** combine a few labelled examples with many unlabelled ones.

## Features and dimensions
- A useful feature is available at the moment you predict.
- Remove features that are constant or duplicated, and check any that predict suspiciously well.
- **PCA** replaces many correlated numeric columns with fewer combined ones. Scale the columns first.

## Cross-validation and leakage
Cross-validation trains on some parts of the data and tests on the rest, in turn. **Leakage** happens when information from the test data, or from the future, reaches training. Scores then look good and fail in use. Fit scaling, imputing and selection inside a pipeline so that they learn from the training folds only.

\`\`\`python
from sklearn.datasets import make_classification
from sklearn.decomposition import PCA
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X, y = make_classification(n_samples=500, n_features=20, random_state=0)  # practice data
model = make_pipeline(StandardScaler(), PCA(n_components=10), LogisticRegression())
folds = StratifiedKFold(5, shuffle=True, random_state=0)
print(cross_val_score(model, X, y, cv=folds).mean())
\`\`\`

For data over time, test on later periods than you train on. When several rows come from one farm or person, keep them in the same fold.

## Working with Nepali statistics
- Record the source, year and terms of use of every table.
- Dates may be in Bikram Sambat, and the fiscal year starts in Shrawan (mid-July). Convert before joining.
- District boundaries changed, taking Nepal from 75 to 77 districts. Check which list each table uses.
- Spellings of place names vary, so join on codes where you can.

## Lab
Take a public table, write down how each column could leak the answer, and compare a random split with a split by year.`,
      quiz: [
        ["Which task is unsupervised?", ["Grouping similar households without labels", "Predicting a price from past sales", "Classifying emails already marked as spam", "Estimating yield from labelled records"], 0],
        ["Where should a scaler be fitted during cross-validation?", ["On the training folds only", "On all the data before splitting", "On the test fold only", "It does not need fitting"], 0],
        ["You are forecasting next season's yield. How should you test?", ["Train on earlier years and test on later ones", "Shuffle all years together", "Test on the training rows", "Use only one row"], 0],
        ["Two tables list 75 and 77 districts. What should you do first?", ["Map them to one district list before joining", "Drop the district column silently", "Join them and ignore missing rows", "Add two empty districts"], 0],
      ],
    },
    {
      title: "Classical & Ensemble Models",
      notes: `## Linear and logistic regression
Linear regression predicts a number as a weighted sum of features. Logistic regression turns such a sum into a probability for a class. They are fast, easy to explain and a good baseline. **Regularisation** keeps the weights small and reduces overfitting.

## Random forests and bagging
**Bagging** trains many models on random samples of the rows and averages them. A **random forest** does this with decision trees and also lets each split see only some features, so the trees differ more.

## Gradient boosting
Boosting adds small trees one after another, each correcting the errors left so far. **XGBoost** and **LightGBM** are efficient implementations. The learning rate, number of trees and tree size work together, so stop adding trees when the validation score stops improving.

\`\`\`python
import lightgbm as lgb
from sklearn.datasets import make_friedman1
from sklearn.model_selection import train_test_split

X, y = make_friedman1(n_samples=2000, noise=1.0, random_state=0)  # practice data
X_train, X_valid, y_train, y_valid = train_test_split(X, y, random_state=0)
model = lgb.LGBMRegressor(n_estimators=2000, learning_rate=0.05, verbose=-1)
model.fit(X_train, y_train, eval_X=X_valid, eval_y=y_valid,
          callbacks=[lgb.early_stopping(50, verbose=False)])
print(model.best_iteration_)
\`\`\`

## Calibration and uncertainty
A model is **calibrated** when, among cases given 70%, about 70% turn out positive. Check with a reliability curve. \`CalibratedClassifierCV\` in scikit-learn can adjust the probabilities. For numbers, report an interval as well as a single value, for example by predicting quantiles.

## Lab
Compare a linear model, a random forest and a boosted model on one dataset with the same folds. Report the spread of scores, not only the mean.`,
      quiz: [
        ["How does a random forest make its trees differ?", ["Random samples of rows and a random subset of features at splits", "A different programming language per tree", "Training each tree on the test set", "Giving every tree identical data"], 0],
        ["In gradient boosting, each new tree mainly:", ["Corrects the errors left by the trees so far", "Replaces all earlier trees", "Predicts the feature names", "Scales the data"], 0],
        ["What does early stopping use to decide when to stop?", ["The score on validation data", "The number of columns", "The score on the training data only", "The file size"], 0],
        ["Among 100 cases a calibrated model scores at 0.7, about how many should be positive?", ["70", "100", "30", "7"], 0],
      ],
    },
    {
      title: "MLOps & Model Serving",
      notes: `## Tracking experiments
**MLflow** records the settings, scores and files of each training run, so results can be compared and repeated. Also record the data version and the code commit.

\`\`\`python
import mlflow
from sklearn.datasets import load_diabetes
from sklearn.linear_model import Ridge

X, y = load_diabetes(return_X_y=True)  # practice data
mlflow.set_tracking_uri("sqlite:///mlflow.db")
mlflow.set_experiment("practice")
with mlflow.start_run():
    model = Ridge(alpha=1.0).fit(X, y)
    mlflow.log_param("alpha", 1.0)
    mlflow.log_metric("train_r2", model.score(X, y))
    mlflow.sklearn.log_model(model, name="model", registered_model_name="practice-ridge")
\`\`\`

## Registry and versions
The model registry keeps numbered versions. An **alias** such as \`champion\` points at the version in use, so you can move it forward or back without changing the serving code.

## Serving with FastAPI
- Load the model once at start-up, not for every request.
- Check the type and range of every input.
- Return the model version with each prediction.

\`\`\`python
from fastapi import FastAPI
from pydantic import BaseModel, Field

api = FastAPI()

class Plot(BaseModel):
    rainfall_mm: float = Field(ge=0, le=6000)
    area_ha: float = Field(gt=0)

@api.post("/predict")
def predict(row: Plot):
    estimate = 2.5 * row.area_ha  # replace with your loaded model
    return {"yield_tonnes": estimate, "model_version": "1"}
\`\`\`

## Releasing safely
- A **canary** release sends a small share of traffic to the new version and watches errors and delay before sending more.
- An **A/B test** splits users at random to compare an outcome. Decide the measure and the sample size before you start.
- Keep the old version ready so that you can return to it.

## Lab
Track three runs, register the best one, serve it and practise switching back to the previous version.`,
      quiz: [
        ["What is the purpose of experiment tracking?", ["To compare and repeat training runs", "To make the model larger", "To hide failed runs", "To replace testing"], 0],
        ["What does a registry alias such as champion give you?", ["A way to change the version in use without changing serving code", "A faster GPU", "More training data", "Automatic labels"], 0],
        ["When should an inference service load its model?", ["Once, when it starts", "For every request", "After sending the reply", "Only when it shuts down"], 0],
        ["What is a canary release?", ["Sending a small share of traffic to the new version first", "Replacing all servers at once", "Testing only on training data", "Deleting the old version immediately"], 0],
      ],
    },
    {
      title: "Capstone: Agricultural Yield Prediction",
      notes: `## The task
Predict crop yield for a district and season, using the Department of Agriculture crop data provided for the course. Record where each file came from and what you may do with it.

## Ingestion
- Keep the raw files unchanged and write the cleaning as code.
- Check units (tonnes, hectares, kilograms per hectare), missing years and duplicate rows.
- Use one district list throughout.

## Feature store
A feature store keeps each feature defined once, with the date it became known. A table keyed by district, season and year is enough for this project. For training, join only values that were known before the prediction date.

## Training and tuning
- Start with a baseline: last year's yield, or the average of earlier years.
- Split by year. Never tune on the final test years.
- Report error in the units people use, for each crop and region as well as overall.

\`\`\`python
import pandas as pd

rows = pd.DataFrame({           # made-up numbers
    "district": ["A", "A", "A", "B", "B", "B"],
    "year": [2078, 2079, 2080, 2078, 2079, 2080],
    "yield_t_ha": [3.1, 3.4, 3.2, 2.2, 2.5, 2.4],
}).sort_values(["district", "year"])
rows["last_year"] = rows.groupby("district")["yield_t_ha"].shift(1)
print((rows["yield_t_ha"] - rows["last_year"]).abs().mean())  # baseline error
\`\`\`

## Deployment and monitoring
- Serve predictions with the model and data versions.
- Watch for inputs outside the training range and for changes in their distribution.
- When actual yields arrive, compare them with the predictions.
- State clearly that an estimate is not a measurement.

## What to submit
A link to your repository with a short README: data sources, how to run it, results against the baseline, where it fails and how it is monitored. Submit it from the course's progress page as your capstone.`,
    },
  ],
  finalExam: [
    ["What is data leakage?", ["Information from test data or the future reaching training", "A file being too large", "A slow network", "A model with few features"], 0],
    ["What should you do before applying PCA to columns with different units?", ["Scale them", "Sort them by name", "Convert them to text", "Delete half the rows"], 0],
    ["Several rows come from the same farm. How should cross-validation treat them?", ["Keep them in the same fold", "Spread them across all folds", "Use some for training and the rest for testing", "Duplicate them"], 0],
    ["What does regularisation do?", ["Keeps weights small to reduce overfitting", "Adds more columns", "Removes the need for test data", "Sorts the training rows"], 0],
    ["Which method trains trees independently on random samples and averages them?", ["Bagging", "Boosting", "Calibration", "Imputation"], 0],
    ["What is a reliability curve used for?", ["Checking whether predicted probabilities are calibrated", "Measuring server uptime", "Choosing column names", "Compressing the model"], 0],
    ["Besides settings and scores, what helps you repeat a run?", ["The data version and code commit", "The colour of the dashboard", "The name of the laptop's owner", "The number of meetings held"], 0],
    ["Why validate inputs at an inference endpoint?", ["To reject values the model should not be given", "To retrain the model on each call", "To make responses longer", "To avoid versioning"], 0],
    ["In an A/B test, what should be decided before it starts?", ["The measure and the sample size", "Which version won", "The final report's conclusion", "Which users to remove afterwards"], 0],
    ["What is a sensible first baseline for yield prediction?", ["Last year's yield for the same district", "A random number", "The largest model available", "The test-set average"], 0],
    ["Which features may be used to train a forecast?", ["Those known before the prediction date", "Any recorded after harvest", "The actual yield being predicted", "Values from the final test years only"], 0],
    ["After deployment, what should be done when actual yields arrive?", ["Compare them with the predictions", "Discard them", "Overwrite the predictions to match", "Turn monitoring off"], 0],
  ],
};
