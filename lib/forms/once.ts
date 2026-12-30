/**
 * Says of a field, by its name, that it is sent once, and that only the first
 * under that name counts. A list has a stand-in where there is no JavaScript,
 * and what it stands in for is still sent after it: see `SelectField`. Without
 * this, two answers under one name are a list of both.
 */
export const ONCE = '$once'
