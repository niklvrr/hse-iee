type ReadingItem = [prompt:string, answer:string, choices?:string[]];

export type HseReadingPassage = {
  title:string;
  paragraphs:string[];
  groups:{instruction:string; choices?:string[]; choiceLabels?:'roman'|'letters'; items:ReadingItem[]}[];
};

const facts = ['True','False','Not Given'];
const claims = ['Yes','No','Not Given'];
const factInstruction = 'Choose True if the passage supports the statement, False if it contradicts it, or Not Given if it does neither.';
const claimInstruction = 'Choose Yes if the passage supports the claim, No if it contradicts it, or Not Given if it does neither.';
const multipleChoice = 'Choose the best answer.';
const notes = 'Complete each sentence with words from the passage.';

export const hseReading = {
  'hse-2024-1':[
    {
      title:'What changes the air inside a home?',
      paragraphs:[
        'A. Most of the air that Americans breathe is indoor air. US environmental officials estimate that people spend about nine tenths of their time inside. Yet researchers have a much longer record of studying outdoor pollution than pollution from everyday indoor activities. New experiments are examining what happens when substances from cooking, cleaning and other routine activities mix in the air of an occupied home.',
        'B. Marina Vance’s research team needed somewhere it could track changes in air composition as well as the rate at which outside air entered. An instrumented house at the University of Texas at Austin met those requirements. Some members of the team cooked a Thanksgiving meal and cleaned up afterwards. Others took readings before, during and after the cooking to see how the indoor air changed.',
        'C. The danger is not limited to obvious smoke. Cooking releases tiny particles that can affect the lungs and heart. A wood-burning stove can be a substantial source, while the movement of hot air around gas and electric cookers can carry pollutants into other rooms. Products people use in bathrooms can also affect the air. Some plant-scented products release terpenes, which can enter the air as gases at room temperature.',
        'D. Older furnishings are another concern. In the past, some sofa cushions were made with flame retardants known as PBDEs. Animal research has linked those substances to health problems. Although new sofas no longer use them, older ones are still in service. Heather Stapleton’s team found more PBDEs in children living with the treated sofas than in children whose household furniture did not contain them.',
        'E. In a separate comparison, children living in homes with vinyl flooring throughout had around fifteen times the level of one substance associated with vinyl as children in homes without it. It is often hard to tell which other chemicals a product may release because the ingredients are rarely listed. Stapleton argues that buyers can press manufacturers to disclose more about what goes into flooring and furniture.',
        'F. People can reduce exposure while scientists investigate these mixtures. Washing hands before eating can remove dust that carries certain chemicals. A working extractor fan can clear the air during cooking, and a portable air cleaner can remove airborne particles. Opening windows may help when the air outside is clean, although doing so in very hot or cold weather increases the energy needed to cool or heat the home.',
      ],
      groups:[
        {
          instruction:'Match each paragraph with a heading. Two headings are unused.',
          choiceLabels:'roman',
          choices:['Old products and continuing risks','Ways to reduce exposure','A result nobody predicted','How the experiment was set up','Getting ready to receive guests','A case for better disclosure','Pollution from unsuspected household sources','A shift in what researchers are studying'],
          items:[['Paragraph A','VIII'],['Paragraph B','IV'],['Paragraph C','VII'],['Paragraph D','I'],['Paragraph E','VI'],['Paragraph F','II']],
        },
        {
          instruction:factInstruction,choices:facts,
          items:[
            ['Researchers have studied pollution from everyday activity indoors for as long as they have studied outdoor pollution.','False'],
            ['The team chose a house equipped to make the measurements it needed.','True'],
            ['Chemicals from furnishings affect more children than adults.','Not Given'],
            ['Handwashing before a meal protects people from most chemicals found in a home.','False'],
          ],
        },
      ],
    },
    {
      title:'Teaching computers to sort ancient pottery',
      paragraphs:[
        'The pattern on a pottery fragment is valuable to archaeologists even when the fragment appears too small to reveal the original shape of the pot. Patterns linked to a time and place can help establish when people occupied a site and which communities were in contact. This is especially useful in the American Southwest, where archaeologists often recover large quantities of broken pottery.',
        'Traditionally, specialists handled the actual fragments. They spent hours sorting the pieces, called sherds, and had to learn to recognise styles from incomplete patterns. Experts sometimes disagreed and had difficulty identifying the exact feature behind a decision. For Leszek Pawlowicz and Chris Downum of Northern Arizona University, this inconsistency was a problem that a computer might help solve.',
        'Image-recognition systems known as convolutional neural networks already distinguish objects in photographs. The archaeologists set out to find whether the same technique could distinguish pottery styles. They assembled photos of a particular type of pottery, Tusayan White Ware, and asked four specialists to identify patterns. The photographs on which the specialists agreed became examples for the system to learn from.',
        'When the system was tested, it classified fragments about as accurately as two of the specialists and more accurately than the other two. It could also justify its choices by marking the areas of an image that most influenced the result. Those highlights let an archaeologist see which details mattered to the classification.',
        'The researchers expect that the method could help reunite pieces of one pot or compare similarities and differences in pottery across ancient settlements. It might also link designs to buildings whose dates are already known. Stephen Plog, a specialist in ceramics from the region, argued that the traditional sorting system had run its course. The Arizona team plans to investigate other archaeological applications.',
      ],
      groups:[
        {
          instruction:multipleChoice,
          items:[
            ['What can the new system do with images of old pottery?','C',['Reconstruct missing pieces','Calculate when the pot broke','Sort fragments into recognised styles']],
            ['Which step was unnecessary with the older sorting method?','C',['Handling pieces individually','Assigning fragments to groups','Working from a collection of photos']],
            ['What can a pottery pattern reveal about the place where it was found?','B',['The type of soil at the site','When people inhabited the site','The names of the potters']],
            ['How did the team obtain reliable labels for its training photographs?','C',['It grouped complete pots by their size','It let the system label its own examples','It brought in specialists to agree on the styles']],
            ['What could the image highlights help the machine do?','A',['Show why it had chosen a category','Work out who originally made the fragment','Replace a damaged section of the image']],
          ],
        },
        {
          instruction:claimInstruction,choices:claims,
          items:[
            ['The researchers saw potential in using a CNN for archaeological classification.','Yes'],
            ['The project addressed a difficulty that experts could disagree about and struggle to explain.','Yes'],
            ['The proposed regional comparison would look only for traits shared by the pottery.','No'],
            ['Plog regards the traditional system as suitable for continued use.','No'],
            ['The team plans to apply the system to contemporary artwork.','Not Given'],
          ],
        },
      ],
    },
    {
      title:'How reliable is a sudden insight?',
      paragraphs:[
        'A solution sometimes comes to mind before a person can describe how they reached it. Researchers led by Carola Salvi compared the accuracy of this experience with that of a more deliberate approach. Salvi pointed out that accounts of major discoveries tend to remember successful insights and overlook failed ones. The team wanted an experiment that counted both.',
        'The experiments used four sets of puzzles. One used word puzzles, one used pictures, and two combined language and visual elements. In one kind of word puzzle, a participant had to find a word that could form compounds with three given words. In a picture puzzle, the participant identified an object from an image that had been rearranged.',
        'On each trial participants had about fifteen seconds to respond. They then described their solution as the result of insight or of conscious analysis. In the word puzzles, 94 percent of answers reported as insights were correct, compared to 78 percent of analytical answers. In the picture puzzles the corresponding rates were 78 and 42 percent.',
        'As the deadline drew close, the probability of a wrong answer rose. Many of the incorrect last-second replies came from analytical thinkers, and the pattern suggests that some were guessing. Salvi noted that pressure may get people to submit a reply while reducing the chance of a creative breakthrough. A flexible target can be more appropriate when the quality of an idea matters.',
        'John Kounios suggested giving a new idea time to emerge when an unfamiliar problem requires creativity. A deliberate procedure is a better fit for tasks such as arithmetic, where a known method is available. Mark Beeman explained why an insight cannot be directed step by step: the processing takes place before the person becomes aware of the result. Emanuela Bricolo argued that a genuinely sudden idea deserves serious attention because it can be more accurate than a solution worked out consciously.',
      ],
      groups:[
        {
          instruction:'Match each statement with the researcher who expressed it. A name can be used more than once.',
          choiceLabels:'letters',
          choices:['John Kounios','Carola Salvi','Mark Beeman','Emanuela Bricolo'],
          items:[
            ['An idea that appears suddenly deserves to be considered seriously.','D'],
            ['An unfamiliar problem may be worth giving extra time for an insight to develop.','A'],
            ['Deliberate analysis suits problems with a known method.','A'],
            ['We cannot direct a process that happens before we become aware of the answer.','C'],
            ['Pressure to meet a deadline can make a creative answer less likely.','B'],
            ['People remember successful breakthroughs and tend to leave failed insights out of the story.','B'],
          ],
        },
        {
          instruction:notes,
          items:[
            ['The experiments used word puzzles, puzzles with ___, and puzzles that used both.','visual elements'],
            ['Most of the word-puzzle answers that participants attributed to ___ were correct.','insight/insights'],
            ['Replies given just before the deadline had a higher ___ of being wrong.','probability'],
            ['Many wrong answers at the last moment came from ___.','analytical thinkers'],
          ],
        },
      ],
    },
  ],
  'hse-2024-2':[
    {
      title:'Why shopping recommendations change what we buy',
      paragraphs:[
        'A. Uma Karmarkar of UC San Diego studied how the items around a product affect an online purchase. A shopper considering a game was more likely to buy it when nearby recommendations showed other games. Putting products from unrelated categories beside it made a purchase less likely.',
        'B. The researchers recorded where shoppers looked using eye-tracking sensors. When the recommended products were unrelated to the main item, they attracted more attention than recommendations from the same category. The time participants spent looking at the main item itself stayed about the same.',
        'C. Karmarkar expected that a display might change the appeal of the product. Instead, participants continued to rate the same item similarly across display types. What changed was how often they decided to buy it. An online page can therefore affect the decision to go ahead without changing the product’s appeal.',
        'D. Seeing related products can reassure a shopper that the category is the one they want. A mixture of items makes different purchases compete for attention. Karmarkar compares the situation to entering a large shop for a board game and beginning to wonder whether there is something else you would rather spend your money on.',
        'E. Fifty-eight adults made thirty-six shopping decisions about real products with real money. The effect on purchases matched results Karmarkar had reported in 2017. This time the researchers could also see where shoppers directed their attention. Similar products still encouraged purchases when the recommendations displayed attention-grabbing information such as prices.',
        'F. Online stores have reasons to recommend products from a different category. They may want to clear seasonal stock or use a shopper’s history to cross-sell another product. Conversations with retail specialists helped Karmarkar understand how recommendation systems are designed around these different goals.',
        'G. While browsing games one October, Karmarkar refreshed a product page and found Halloween costumes beside it. She realised that the retailer might have inferred that she had a family and wanted to sell its seasonal stock. Her findings suggest that the display may have made her less likely to buy the game she had been looking at.',
        'H. The findings help shoppers understand why the choice they make can differ from the preference they started with. Someone who knows exactly what they want may ignore most recommendations. A person browsing without a set plan may pay attention to whatever the page puts nearby.',
      ],
      groups:[
        {
          instruction:'Match paragraphs B to G with headings. Two headings are unused.',
          choiceLabels:'roman',
          choices:['The steps of the experiment','New evidence for an earlier finding','An unexpected difference between liking and buying','How variety draws attention away','Recommendation systems with different retail goals','A shopper’s own experience','Bringing more visitors to a store','What the eye tracker revealed'],
          items:[['Paragraph B','VIII'],['Paragraph C','III'],['Paragraph D','IV'],['Paragraph E','II'],['Paragraph F','V'],['Paragraph G','VI']],
        },
        {
          instruction:multipleChoice,
          items:[
            ['Which result did Karmarkar report?','B',['Unrelated recommendations helped sell the featured item','Similar recommendations helped sell the featured item','The recommendations had no effect on purchases']],
            ['Why does Karmarkar compare a mixed display to a large physical shop?','B',['A wide choice makes the original purchase more certain','A wide choice can make you reconsider the original purchase','A wide choice always leads to a different purchase']],
            ['What does the Halloween example illustrate?','C',['The retailer could tell precisely what she needed','An unusual recommendation improved her opinion of the game','An unrelated recommendation could distract her from buying the game']],
            ['What can shoppers learn from the study?','C',['How to discover which product types they like most','How to calculate the price of an online display','How recommendations can influence what they choose']],
          ],
        },
      ],
    },
    {
      title:'Looking for a Viking trading centre',
      paragraphs:[
        'Before roadwork near Steinkjer, Geir Grønnesby and Ellen Grav Ellingsen excavated two boat graves at the farm of Lø. The finds suggested that the site might be near a Viking trading centre. It was an unexpected result for an investigation mainly conducted because of a highway upgrade.',
        'Norse sagas describe Steinkjer as a place that briefly overtook Nidaros, the city now known as Trondheim, in importance. Historians knew of the trading centre from these accounts and had little evidence of its location. The discovery at Lø gave them a new place to look.',
        'Few traces would remain from temporary market buildings or goods made of organic material. Coins found in the region offered a more lasting clue because some were minted abroad. Geography mattered too. Steinkjer sits at the mouth of a river near the inland end of Trondheim Fjord, where waterways and flat farming land would have made it a natural point of exchange.',
        'The team plotted the locations of relevant finds on detailed maps. They expected goods linked to trading to be more concentrated near a market. The pattern on the maps supported their interpretation. Two finds at Lø provided different clues about people. The fine silver buttons indicated that the person buried with them held high status. The way the balance scales had been adapted suggested that their owner earned a living as a merchant.',
        'The researchers cannot point to an exact site. The area near the modern church is plausible because the water level at the time would have been several metres higher. Even if that identifies the trading centre, the later shift towards Trondheim presents another problem. Competition between local rulers is one possible explanation, and the finds cannot settle the matter on their own.',
      ],
      groups:[
        {
          instruction:claimInstruction,choices:claims,
          items:[
            ['The archaeologists expected their finds to establish where the Norse sagas originated.','Not Given'],
            ['The sagas describe Steinkjer as important in its day.','Yes'],
            ['Finds at Lø provided clues about the location of the market.','Yes'],
            ['The researchers dismissed the shape and position of the land as irrelevant.','No'],
            ['The evidence identifies the exact location of the market.','No'],
            ['The discoveries are certain to explain the later movement of trade to Trondheim.','No'],
          ],
        },
        {
          instruction:'Match each clue with the item or resource it describes.',
          choiceLabels:'letters',
          choices:['Coins','Maps of the finds','Silver buttons','Balance scales'],
          items:[
            ['Objects known to have been minted outside the region','A'],
            ['A resource that showed whether finds were concentrated in the expected area','B'],
            ['Equipment that suggested how its owner made a living','D'],
            ['Ornaments that indicated the status of the person buried with them','C'],
          ],
        },
      ],
    },
    {
      title:'A gene linked to the expansion of the human brain',
      paragraphs:[
        'One question about human evolution is why the neocortex, an area involved in abilities such as planning and language, became so large. The gene ARHGAP11B occurs in humans. Scientists have studied part of its effect in marmosets, which share many characteristics typical of primates with us. In the study, the developing marmoset neocortex became larger and developed additional folds. Folds add surface area without requiring the same increase in overall size.',
        'ARHGAP11B first emerged several million years ago when a related gene was duplicated. The first version is different from the one found in people now. Another change in human ancestors produced the human-specific gene. Wieland Huttner, one of the researchers, explained that the human-specific sequence is essential for increasing the number of the relevant stem cells.',
        'Earlier evidence had come from mice and ferrets, whose development may differ from that of humans in important ways. To investigate a closer relative, the team considered macaques and marmosets. The marmoset was preferred because its neocortex is normally small and smooth, making changes easier to detect than in the already folded macaque brain. The study involved a lentivirus unable to replicate.',
        'The results supported the researchers’ prediction about how the gene affects the developing neocortex. Other scientists noted its possible relevance to the production of some neurons. The gene lies in a region of the genome associated with several health conditions, which makes the region a useful subject for research. The study does not demonstrate that the gene protects people from any of those conditions.',
        'Knowledge of brain development could inform future research into treatment, but changing a human gene also raises ethical questions. Huttner said that he would consider such an intervention to treat a disease caused by an identified abnormal mutation. In that case the aim would be to restore the normal sequence.',
      ],
      groups:[
        {
          instruction:factInstruction,choices:facts,
          items:[
            ['Humans and marmosets have several characteristics in common as primates.','True'],
            ['The version of ARHGAP11B in modern humans is the same as the earliest version.','False'],
            ['The scientists chose a species in which the change in the neocortex would be easier to detect.','True'],
            ['The team aimed to investigate the effect of this gene in human embryos.','Not Given'],
            ['The results supported the prediction about the gene’s effect.','True'],
            ['The study showed that the gene protects humans from certain disorders.','False'],
          ],
        },
        {
          instruction:notes,
          items:[
            ['Extra folds increase the ___ of the brain.','surface area/surface'],
            ['The ___ is essential for the increase in the number of relevant stem cells.','human-specific sequence/human-specific gene'],
            ['The lentivirus mentioned in the study cannot ___.','replicate'],
            ['According to Huttner, an intervention could be considered only if the person had an identified ___ to be treated.','abnormal mutation/mutation/disease'],
          ],
        },
      ],
    },
  ],
} satisfies Record<string,[HseReadingPassage,HseReadingPassage,HseReadingPassage]>;
