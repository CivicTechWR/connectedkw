'use server';

import {
  createDirectus,
  staticToken,
  rest,
  readItem,
  readItems,
  registerUser,
  registerUserVerify,
  updateItem,
  authentication,
  login,
  uploadFiles,
  importFile,
  createItem,
} from '@directus/sdk';

import { getServerSession } from "next-auth"
import { options } from "utils/auth/options"

import { revalidatePath } from 'next/cache';
import { SCORE_FIELDS } from 'components/one-million-neighbours/boundaryLevels';

const directus = createDirectus(process.env.DIRECTUS_URL)
  .with(rest())
  .with(staticToken(process.env.DIRECTUS_TOKEN));
const client = createDirectus(process.env.DIRECTUS_URL)
  .with(authentication('json'))
  .with(rest());

const directusClient = (token = '') => {
  if (token) {
    return createDirectus(process.env.DIRECTUS_URL ?? '')
      .with(staticToken(token))
      .with(rest());
  }
  return createDirectus(process.env.DIRECTUS_URL ?? '')
    .with(
      authentication('cookie', { credentials: 'include', autoRefresh: true })
    )
    .with(rest());
};

const uploadImage = async (formData) => {
  try {
    const result = await directus.request(uploadFiles(formData));
    return result;
  } catch (error) {
    console.log({ error });
    return error;
  }
};

const getActivities = async (limit = -1, offset = 0) => {
  try {
    const events = await directus.request(
      readItems('events', {
        fields:
          '*,location,location.*,categories.categories_id.*,tags.tags_id.*,image.*',
        filter: {
          status: {
            _eq: 'published',
          },
          classification: {
            _eq: 'activity',
          },
          _and: [
            {
              _or: [
                {
                  starts_at: {
                    _null: true,
                  },
                },
                {
                  starts_at: {
                    _lte: new Date().toISOString(),
                  },
                },
              ],
            },
            {
              _or: [
                {
                  ends_at: {
                    _null: true,
                  },
                },
                {
                  ends_at: {
                    _gte: new Date().toISOString(),
                  },
                },
              ],
            },
          ],
        },
        sort: ['starts_at', 'ends_at'],
        limit: limit,
      })
    );

    const result = events.map((event) => {
      return {
        ...event,
        categories: event.categories.map((cat) => ({ ...cat.categories_id })),
        tags: event.tags.map((tag) => ({ ...tag.tags_id })),
      };
    });

    return result;
  } catch (error) {
    console.log(JSON.stringify(error));
    return null;
  }
};

const getEvents = async (limit = -1, offset = 0) => {
  try {
    const events = await directus.request(
      readItems('events', {
        fields:
          'id,slug,featured,title,starts_at,ends_at,external_link,link_text,price,data_source,classification,location_source_text,location,location.name,location.map_point,categories.categories_id.name,categories.categories_id.id,tags.tags_id.id,tags.tags_id.name,image.*',
        filter: {
          status: {
            _eq: 'published',
          },
          classification: {
            _eq: 'event',
          },
          _or: [
            {
              _and: [
                {
                  starts_at: {
                    _lte: new Date().toISOString(),
                  },
                },
                {
                  ends_at: {
                    _gte: new Date().toISOString(),
                  },
                },
              ],
            },
            {
              _and: [
                {
                  starts_at: {
                    _gte: new Date().toISOString(),
                  },
                },
                {
                  ends_at: {
                    _null: true,
                  },
                },
              ],
            },
            {
              _and: [
                {
                  starts_at: {
                    _gte: new Date().toISOString(),
                  },
                },
                {
                  ends_at: {
                    _gte: new Date().toISOString(),
                  },
                },
              ],
            },
          ],
        },
        sort: ['starts_at'],
        limit: limit,
        offset: offset,
      })
    );

    const result = events.map((event) => {
      return {
        ...event,
        categories: event.categories.map((cat) => ({ ...cat.categories_id })),
        tags: event.tags.map((tag) => ({ ...tag.tags_id })),
      };
    });

    return result;
  } catch (error) {
    console.log(JSON.stringify(error));
    return [];
  }
};

const getEventCategories = async (events) => {
  const eventIds = events.map((e) => e.id);

  try {
    const result = await directus.request(
      readItems('categories', {
        fields: 'id,name,description,slug',
        filter: {
          status: {
            _eq: 'published',
          },
          events: {
            events_id: {
              _in: eventIds,
            },
          },
        },
      })
    );

    return result;
  } catch (error) {
    console.log(JSON.stringify(error));
    return [];
  }
};

const getCategories = async (category_group) => {
  try {
    const result = await directus.request(
      readItems('categories', {
        fields: 'id,name,description,slug',
        filter: {
          status: {
            _eq: 'published',
          },
          category_group: {
            group: {
              _eq: category_group,
            },
          },
        },
      })
    );

    return result;
  } catch (error) {
    console.log(JSON.stringify(error));
    return [];
  }
};

const getEventTags = async (events) => {
  const eventIds = events.map((e) => e.id);

  try {
    const result = await directus.request(
      readItems('tags', {
        fields: 'id,name,description,slug',
        filter: {
          status: {
            _eq: 'published',
          },
          events: {
            events_id: {
              _in: eventIds,
            },
          },
        },
      })
    );
    return result;
  } catch (error) {
    console.log({ error });
    return [];
  }
};

const getTags = async (tag_group) => {
  try {
    const result = await directus.request(
      readItems('tags', {
        fields: 'id,name,description,slug',
        filter: {
          status: {
            _eq: 'published',
          },
          tag_group: {
            group: {
              _eq: tag_group,
            },
          },
        },
      })
    );
    return result;
  } catch (error) {
    console.log({ error });
    return [];
  }
};

const getDataSources = async () => {
  try {
    const result = await directus.request(
      readItems('data_sources', {
        fields: '*',
        filter: {
          status: {
            _eq: 'published',
          },
        },
      })
    );

    return result;
  } catch (error) {
    console.log({ error });
    return [];
  }
};

const getEventBySlug = async (slug) => {
  try {
    const events = await directus.request(
      readItems('events', {
        fields:
          '*,location,location.*,categories.categories_id.*,tags.tags_id.*,image.*',
        filter: {
          status: {
            _eq: 'published',
          },
          slug: {
            _eq: slug,
          },
        },
      })
    );

    const result = events.map((event) => {
      return {
        ...event,
        categories: event.categories.map((cat) => ({ ...cat.categories_id })),
        tags: event.tags.map((tag) => ({ ...tag.tags_id })),
      };
    });

    if (result[0]) {
      return result[0];
    } else {
      throw Error('No results returned for query');
    }
  } catch (error) {
    console.log({ error });
    return [];
  }
};

const getCollectionBySlug = async (slug) => {
  try {
    const results = await directus.request(
      readItems('collections', {
        fields:
          '*, events.events_id.*, events.events_id.image.*, points_of_interest.points_of_interest_id.*, points_of_interest.points_of_interest_id.image.*',
        filter: {
          status: {
            _eq: 'published',
          },
          slug: {
            _eq: slug,
          },
        },
      })
    );

    const items = results.map((result) => {
      return {
        ...result,
        events: result.events.map((event) => ({ ...event.events_id })),
        points_of_interest: result.points_of_interest.map((poi) => ({
          ...poi.points_of_interest_id,
        })),
      };
    });

    if (items[0]) {
      return items[0];
    } else {
      throw Error('No results returned for query');
    }
  } catch (error) {
    console.log({ error });
    return [];
  }
};

const getFeaturesByCollection = async (collectionId) => {
  try {
    const features = await directus.request(
      readItems('points_of_interest', {
        fields:
          '*,location.*,categories.categories_id.*,tags.tags_id.*,images.directus_files_id.*',
        filter: {
          status: {
            _eq: 'published',
          },
          collections: {
            collections_id: {
              id: {
                _eq: collectionId,
              },
            },
          },
        },
        limit: -1,
      })
    );

    const result = features.map((feature) => {
      return {
        ...feature,
        categories: feature.categories.map((cat) => ({ ...cat.categories_id })),
        tags: feature.tags.map((tag) => ({ ...tag.tags_id })),
        images: feature.images.map((img) => ({ ...img.directus_files_id })),
      };
    });

    return result;
  } catch (error) {
    console.log(JSON.stringify(error));
    return [];
  }
};

const getFeaturesTags = async (features) => {
  const featuresIds = features.map((p) => p.id);

  try {
    const result = await directus.request(
      readItems('tags', {
        fields: 'id,name,description,slug',
        filter: {
          status: {
            _eq: 'published',
          },
          points_of_interest: {
            points_of_interest_id: {
              _in: featuresIds,
            },
          },
        },
      })
    );
    return result;
  } catch (error) {
    console.log({ error });
    return [];
  }
};

const getFeaturesCategories = async (features) => {
  const featuresIds = features.map((p) => p.id);

  try {
    const result = await directus.request(
      readItems('categories', {
        fields: 'id,name,description,slug',
        filter: {
          status: {
            _eq: 'published',
          },
          points_of_interest: {
            points_of_interest_id: {
              _in: featuresIds,
            },
          },
        },
      })
    );
    return result;
  } catch (error) {
    console.log({ error });
    return [];
  }
};

const getCategoriesByGroup = async (group) => {
  try {
    const result = await directus.request(
      readItems('categories', {
        fields: 'id,name,description,slug,group,colour',
        filter: {
          status: {
            _eq: 'published',
          },
          category_group: {
            _eq: group,
          },
        },
        sort: ['sort'],
      })
    );
    return result;
  } catch (error) {
    console.log({ error });
    return [];
  }
};

const getPageData = async (slug) => {
  try {
    const result = await directus.request(
      readItems('pages', {
        fields:
          '*,collection.id,collection.preview,collection.category_group.*,collection.tag_group.*,share_image.*',
        filter: {
          status: {
            _eq: 'published',
          },
          slug: {
            _eq: slug,
          },
        },
        limit: 1,
      })
    );

    if (result[0]) {
      return result[0];
    } else {
      throw Error(`No results found for ${slug}`);
    }
  } catch (error) {
    console.log({ error });
    return null;
  }
};

const getPagesByTemplate = async (template) => {
  try {
    const result = await directus.request(
      readItems('pages', {
        fields: 'slug,title,description,date_created,main_image.*',
        filter: {
          status: {
            _eq: 'published',
          },
          template: {
            _eq: template,
          },
        },
        sort: ['-date_created'],
        limit: -1,
      })
    );

    return result;
  } catch (error) {
    console.log({ error });
    return [];
  }
};

const getPages = async () => {
  try {
    const result = await directus.request(
      readItems('pages', {
        fields: 'slug,title,description,date_created,main_image.*,template',
        filter: {
          status: {
            _eq: 'published',
          },
        },
        sort: ['-date_created'],
        limit: -1,
      })
    );

    return result;
  } catch (error) {
    console.log({ error });
    return [];
  }
};

const getCamps = async () => {
  try {
    const events = await directus.request(
      readItems('events', {
        fields:
          '*,location,location.*,categories.categories_id.name,categories.categories_id.id,tags.tags_id.id,tags.tags_id.name,image.*',
        filter: {
          status: {
            _eq: 'published',
          },
          classification: {
            _eq: 'camp',
          },
        },
        sort: ['title'],
        limit: -1,
        offset: 0,
      })
    );

    const result = events.map((event) => {
      return {
        ...event,
        categories: event.categories.map((cat) => ({ ...cat.categories_id })),
        tags: event.tags.map((tag) => ({ ...tag.tags_id })),
      };
    });

    return result;
  } catch (error) {
    console.log(JSON.stringify(error));
    return [];
  }
};

const registerProfile = async (profileData) => {
  const session = await getServerSession(options)
  const api = directusClient(session?.access_token)

  try {
    const result = await api.request(
      createItem('profiles', {
        name: profileData.name,
        headline: profileData.headline,
        city: profileData.city,
        bio: profileData.bio,
        interests: profileData.interests,
        experiences: profileData.experiences,
        skills: profileData.skills,
        profile_picture: profileData.profile_picture ? profileData.profile_picture.id : null,
        status: 'pending',
      })
    );
    console.log({result})
    return result;
  } catch (error) {
    return error;
  }
};

export async function registerRequest(requestData) {
  try {
    const result = await directus.request(
      createItem('requests', {
        name: requestData.name,
        email: requestData.email,
        description: requestData.description,
        profile_requested: requestData.profile_requested,
        skills_requested: requestData.skills_requested,
      })
    );
    return result;
  } catch (error) {
    throw error;
  }
}

const register = async (firstName, lastName, email, password) => {
  try {
    const result = await directus.request(
      registerUser(email, password, {
        first_name: firstName,
        last_name: lastName,
        verification_url: process.env.DIRECTUS_VERIFICATION_URL,
      })
    );

    return result;
  } catch (error) {
    return error;
  }
};

const loginUser = async (email, password) => {
  try {
    const response = await client.login(email, password);
    return response;
  } catch (err) {
    const message = err.errors[0].message;
    throw new Error(message);
  }
};

const verifyEmail = async (token) => {
  try {
    await directus.request(registerUserVerify(token));
  } catch (error) {
    return error;
  }
};
const getProfiles = async ({ skillID = -1, slug }) => {
  try {
    //Changed this filter to reference the SKILL ID insteadf of the ID in the junction table
    const filters = {
      status: { _eq: 'public' },
      ...(skillID != -1 && {
        skills: {
          skills_id: {
            id: { _eq: skillID },
          },
        },
      }),
      ...(slug && {
        slug: { _eq: slug },
      }),
    };

    const result = await directus.request(
      readItems('profiles', {
        fields: [
          'id',
          'slug',
          'city',
          'is_visible',
          'is_verified',
          'name',
          'headline',
          'bio',
          'interests',
          'experiences',
          'profile_picture',
          'preferred_contact_method',
          'status',
          'user_created',
          'skills.*.*',
        ],
        filter: filters,
        sort: ['name'],
        limit: -1,
      })
    );

    //console.log(result);
    return result.data || result;
  } catch (error) {
    console.error('Error fetching profiles:', error);
    return [];
  }
};

const getProfileSkills = async () => {
  try {
    const result = await directus.request(
      readItems('skill_categories', {
        fields: 'name,skills.*', // Get skills with their details, not just IDs
        sort: ['name'],
        limit: -1,
      })
    );

    // Transform the data to flatten skills with their categories
    const formattedSkills = [];

    result.forEach((category) => {
      if (category.skills && Array.isArray(category.skills)) {
        category.skills.forEach((skill) => {
          formattedSkills.push({
            value: skill.id || skill, // Use skill ID if available
            label: skill.name || skill, // Use skill name if available, fallback to skill itself
            data: {
              category: category.name, // Category name for searching
            },
          });
        });
      }
    });

    return formattedSkills;
  } catch (error) {
    console.log({ error });
    return [];
  }
};

// // this can probably be merged into getProfile with an optional parameter
// const getProfileById = async (profileID) => {
//   try {

//     const result = await directus.request(
//       readItems("profiles", {
//         fields: [
//           "id",
//           "city",
//           "is_visible",
//           "is_verified",
//           "name",
//           "headline",
//           "bio",
//           "interests",
//           "experiences",
//           "profile_picture",
//           "preferred_contact_method",
//           "status",
//           "user_created",
//           "skills"
//         ],
//         filter: {id: {_eq: profileID}},
//         sort: ["id"],
//         limit: -1,
//       })
//     );

//     //console.log(result);
//     return result.data || result;
//   } catch (error) {
//     console.error("Error fetching profiles:", error);
//     return [];
//   }
// };

const searchVenues = async (query) => {
  try {
    const locations = await directus.request(
      readItems('locations', {
        fields: ['id'],
        search: query,
        limit: 1,
      })
    );

    return locations[0];
  } catch (error) {
    console.log({ error });
    return null;
  }
};

export async function getMapList() {
  try {
    const maps = await directus.request(
      readItems('maps', {
        sort: ['title'],
        filter: {
          status: {
            _eq: 'published',
          },
        },
      })
    );
    return maps;
  } catch (error) {
    console.error('Error fetching maps:', error);
    return [];
  }
}

export async function getMapBySlug(slug) {
  try {
    const maps = await directus.request(
      readItems('maps', {
        filter: {
          slug: {
            _eq: slug,
          },
          status: {
            _eq: 'published',
          },
        },
        limit: 1,
      })
    );
    return maps?.[0] || null;
  } catch (error) {
    console.error('Error fetching map:', error);
    return null;
  }
}

const getEventById = async (id) => {
  const event = await directus.request(readItem('events', id));
  return event;
};

const updateEvent = async (id, data) => {
  const event = await directus.request(updateItem('events', id, data));
  return event;
};

const importImage = async (url, title) => {
  if (!url) return null;
  try {
    const image = await directus.request(
      importFile(url, {
        title: title,
      })
    );
    return image;
  } catch (err) {
    console.log(err);
    return null;
  }
};

const searchLocation = async (locationText) => {
  const locations = await directus.request(
    readItems('locations', {
      fields: ['id'],
      search: locationText,
      limit: 1,
    })
  );

  if (locations && locations[0]) {
    return locations[0].id;
  } else {
    return null;
  }
};

const createEvent = async (eventData) => {
  try {
    const locationText = [
      eventData.location_name,
      eventData.location_address,
      eventData.location_source_text,
    ]
      .filter(Boolean)
      .join(', ');
    const locationId = await searchLocation(locationText);

    if (locationId) {
      eventData.location = locationId;
    }

    if (!eventData.location_source_text) {
      eventData.location_source_text = locationText;
    }

    const image = await importImage(eventData.image_url, eventData.title);

    const event = await directus.request(
      createItem('events', {
        title: eventData.title,
        description: eventData.description,
        starts_at: eventData.starts_at,
        ends_at: eventData.ends_at || null,
        location: eventData.location,
        location_source_text: eventData.location_source_text,
        external_link: eventData.external_link || eventData.url || null,
        link_text: eventData.link_text || 'Event page',
        price: eventData.price,
        data_source: eventData.data_source || null,
        image: eventData.image ? eventData.image : image?.id || null,
        image_url: eventData.image_url,
        tags: eventData.tags,
        status: eventData.status || 'draft',
      })
    );

    revalidatePath('/events');
    return event;
  } catch (error) {
    console.log(error.errors);
    return null;
  }
};

const getNeighbourhoodData = async () => {
  const data = await directus.request(
    readItems('Waterloo_Region_ADAs_Properties', {
      fields: '*',
    })
  );

  console.log(data[0]);

  return data;
}

const getNeighbourhoodGeography = async () => {
  const data = await directus.request(
    readItems('Waterloo_Region_ADAs', {
      fields: '*',
    })
  );

  return data
};

// The One Million Neighbours boundary datasets all have a 2025 population estimate and the same 2025 score
// for each service, which are used to rank areas into access tiers
const BOUNDARY_FIELDS = ['population_2025_estimate', ...Object.values(SCORE_FIELDS), 'geometry']

const getDisseminationAreas = async () => {
  const data = await directus.request(
    readItems('map_for_web', {
      fields: ['DAUID', 'city', ...BOUNDARY_FIELDS],
      limit: -1,
    })
  );

  return data
};

const getAggregateDisseminationAreas = async () => {
  const [areas, names] = await Promise.all([
    directus.request(
      readItems('ada_with_scores', {
        fields: ['ADAUID', ...BOUNDARY_FIELDS],
        limit: -1,
      })
    ),
    // ada_with_scores has no names, so they come from the 2021 ADA data, whose DGUIDs end in the ADAUID
    directus.request(
      readItems('Waterloo_Region_ADAs', {
        fields: ['DGUID', 'GEO_NAME'],
        limit: -1,
      })
    ),
  ]);

  const namesById = new Map(names.map(({ DGUID, GEO_NAME }) => [DGUID.slice(-8), GEO_NAME]));
  return areas.map(area => ({ ...area, GEO_NAME: namesById.get(area.ADAUID) ?? null }))
};

// Census subdivisions, i.e. the region's seven municipalities
const getCensusSubdivisions = async () => {
  const data = await directus.request(
    readItems('csd_with_scores', {
      fields: ['CSDUID', 'CSDNAME', ...BOUNDARY_FIELDS],
      limit: -1,
    })
  );

  return data
};

// City wards in Kitchener, Waterloo and Cambridge
const getWards = async () => {
  const data = await directus.request(
    readItems('wards_with_scores', {
      fields: ['WARD', 'CITY', ...BOUNDARY_FIELDS],
      limit: -1,
    })
  );

  return data
};

// Each city's own planning boundaries, e.g. Kitchener planning communities and township settlement areas
const getPlanningBoundaries = async () => {
  const data = await directus.request(
    readItems('planning_boundaries_with_scores', {
      fields: ['NAME', 'TYPE', ...BOUNDARY_FIELDS],
      limit: -1,
    })
  );

  return data
};

const getParks = async () => {
  const data = await directus.request(
    readItems('parks', {
      fields: ['geometry'],
      limit: -1,
    })
  );

  return data
};

// Amenity points for the map's "Amenities" layers, with only the fields their hover labels use.
// Each collection has its own function rather than one that takes a collection name, because this file's
// exports are server actions that browsers can call.
const getAmenityPoints = (collection, fields) => directus.request(
  readItems(collection, {
    fields: [...fields, 'geometry'],
    limit: -1,
  })
);

const getChildcare = async () => getAmenityPoints('childcare', ['name']);
const getCommunitySpaces = async () => getAmenityPoints('community', ['name', 'description']);
const getHealthcare = async () => getAmenityPoints('health', ['name', 'type']);
const getLibraries = async () => getAmenityPoints('libraries', ['name']);
const getSchools = async () => getAmenityPoints('schools', ['name']);
const getTransit = async () => getAmenityPoints('transit', ['name']);

export {
  getEvents,
  getEventCategories,
  getCategories,
  getTags,
  getEventTags,
  getEventBySlug,
  getCollectionBySlug,
  getDataSources,
  getActivities,
  getFeaturesByCollection,
  getFeaturesTags,
  getFeaturesCategories,
  getCategoriesByGroup,
  getPageData,
  getPagesByTemplate,
  getPages,
  getCamps,
  registerProfile,
  register,
  loginUser,
  verifyEmail,
  getProfiles,
  getProfileSkills,
  uploadImage,
  searchVenues,
  getEventById,
  updateEvent,
  importImage,
  createEvent,
  directusClient,
  getNeighbourhoodData,
  getNeighbourhoodGeography,
  getDisseminationAreas,
  getAggregateDisseminationAreas,
  getCensusSubdivisions,
  getWards,
  getPlanningBoundaries,
  getParks,
  getChildcare,
  getCommunitySpaces,
  getHealthcare,
  getLibraries,
  getSchools,
  getTransit,
};
