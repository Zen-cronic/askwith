# Reading people who sign

On December 30, 2026 we ran 14 one-sentence clips from [2M-Flores ASL](https://huggingface.co/datasets/facebook/2M-Flores-ASL) (CC BY-SA 4.0) through both IRIS 5 models. Each clip shows a person signing a sentence they were given in English. We got 13 readings from each model back and compared them with that English.

| Model | Readings | Meaning changed |
|---|---|---|
| `iris.5.gaze` | 13 | 5 |
| `iris.5.glance` | 13 | 5 |

The readings where we judged that the meaning changed:

| Clip | Model | Signed from | Read as | Confidence |
|---|---|---|---|---|
| dev_163 | `iris.5.gaze` | They also said in a statement, "The crew is currently working to determine the best method of safely extracting the ship". | They also said the crew is now on the highway, working to determine the best way to clear the road. If you are driving, pull over to the side of the road. | 0.72 |
| dev_163 | `iris.5.glance` | They also said in a statement, "The crew is currently working to determine the best method of safely extracting the ship". | They also said the crew is now figuring out the best way to do it. | 0.94 |
| dev_170 | `iris.5.gaze` | Perry specifically said, "There are few places in the world better equipped to meet the challenge that is posed in this case." | Perry says there are several places in the world that have the resources to handle this situation. | 0.97 |
| dev_170 | `iris.5.glance` | Perry specifically said, "There are few places in the world better equipped to meet the challenge that is posed in this case." | Perry said there are several places in the world that have the resources to handle this situation. | 0.99 |
| dev_236 | `iris.5.gaze` | When asked what the father said, she answered "He couldn't say a thing - he just stood there blinking." | When asked what his father said, he answered, "Dad can't say anything. He just stood there, blinking." | 0.99 |
| dev_236 | `iris.5.glance` | When asked what the father said, she answered "He couldn't say a thing - he just stood there blinking." | When he asks what his dad says, he answers that his father can't say anything. He just stands there. | 0.99 |
| dev_257 | `iris.5.gaze` | She said, "There is no intelligence to suggest that an attack is expected imminently. | Her statement said there is information related to this matter that will be coming soon. But there is no indication of when it will be released or when anyone will return; nothing is certain. | 0.81 |
| dev_346 | `iris.5.glance` | "Luckily nothing happened to me, but I saw a macabre scene, as people tried to break windows in order to get out. | Fortunately, nothing happened, but we saw that he was very scared of the people in the voice when he broke the window. | 0.99 |
| devtest_145 | `iris.5.glance` | "This is not going to be goodbye. This is the closing of one chapter and the opening of a new one." | "Not goodbye." The book opened to one chapter, turning up a new one. | 0.99 |
| devtest_99 | `iris.5.gaze` | In an interview, he said the new variant was "very highly troubling and alarming because of the very high fatality rate." | During the interview, he said a new variant is very concerning, causing a lot of concern and anxiety because of its high rate. | 0.71 |

**How far to trust this.** We made these judgements by comparing two English texts, and nobody who signs has checked them. Some are close calls: another reader might add `dev_172` or drop `dev_170`. A difference can also come from the signing, not the reading. Fourteen clips are too few to rank the models.

It was enough to settle one thing. A reading can be fluent, confident and wrong, so the worker approves every request before the manager sees it.

All 26 readings, with their job ids, are in [readings.json](readings.json). The sentences in both files are from the dataset and keep its CC BY-SA 4.0 licence.
